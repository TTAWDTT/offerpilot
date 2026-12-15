package edu.tongji.offerpilot.ai;

import edu.tongji.offerpilot.shared.entity.ApplicationRecord;
import edu.tongji.offerpilot.shared.entity.ExperienceCard;
import edu.tongji.offerpilot.shared.model.AiMode;
import edu.tongji.offerpilot.shared.util.JsonCodec;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

final class ResumeTailoring {
	private static final Pattern NUMBER = Pattern.compile("\\d+(?:[.,]\\d+)*(?:[%％])?");
	private static final Pattern CREDENTIAL = Pattern.compile("本科|学士|硕士|研究生|博士|学历|大学|学院|公司|集团");
	private static final Pattern CLAIM = Pattern.compile("主导|带领|独立|专利|获奖|上线|生产环境|覆盖率|吞吐量|准确率|延迟|耗时");
	private final AiGateway gateway;
	private final JsonCodec json;

	ResumeTailoring(AiGateway gateway, JsonCodec json) {
		this.gateway = gateway;
		this.json = json;
	}

	record Selection(List<ExperienceCard> cards, Map<Long, List<String>> rewrites, AiMode mode) {}
	record Source(long cardId, String title, List<String> facts, List<String> skills) {}
	record Bullet(int fact, String text) {}
	record Section(long cardId, List<Bullet> bullets) {}
	record Draft(List<Section> sections) {}

	Selection select(ApplicationRecord target, List<ExperienceCard> ranked, int topN, AiMode extractionMode) {
		var original = List.copyOf(ranked.subList(0, Math.min(topN, ranked.size())));
		if (ranked.isEmpty() || extractionMode == AiMode.FALLBACK) {
			return new Selection(original, Map.of(), extractionMode);
		}
		var candidates = ranked.stream().limit(12).toList();
		Map<Long, Source> sources = new LinkedHashMap<>();
		for (var card : candidates) {
			List<String> facts = new ArrayList<>();
			facts.add(TextUtil.redact(card.getSummary()));
			json.readStringList(card.getHighlightsJson()).stream().map(TextUtil::redact).forEach(facts::add);
			sources.put(card.getId(), new Source(card.getId(), TextUtil.redact(card.getTitle()), facts,
					json.readStringList(card.getSkillsJson())));
		}
		String prompt = """
				你是一名技术简历编辑。按照目标岗位的实际职责，从给出的经历中选择最相关的 1 到 %d 段并排序。
				以中文改写每段中最能证明胜任能力的 1 到 3 个要点，短句以具体动作起笔，保留原有技术名、可验证的结果和数字。
				每个要点只允许改写同一条 facts 原文。fact 是该段 facts 中从 1 开始的序号。优先选有细节的事实，不必用完名额。
				不要把 JD 的要求当作已有经历。保留原有指标名和职责边界，勿把参与改为主导或将耗时改成吞吐量。
				不要夸大个人贡献或虚构效果、技术、数值、证书、身份。
				不输出公司、学校、日期、学历、标题、姓名和联系方式，这些字段由程序填入。不要写求职建议、匹配说明或自我评价。
				只返回 JSON {"sections":[{"cardId":原始卡片整数ID,"bullets":[{"fact":1,"text":"改写后的要点"}]}]}。
				目标与候选经历数据如下
				""".formatted(topN) + json.toJson(Map.of("target", TextUtil.redact(target.getTargetTitle()),
						"jd", TextUtil.redact(TextUtil.truncate(target.getDescription(), 6000)), "cards", sources.values()));
		var generated = gateway.structured("resume_tailor", prompt, Draft.class,
				draft -> grounded(draft, sources, topN), () -> new Draft(List.of()));
		if (generated.mode() == AiMode.FALLBACK) {
			return new Selection(original, Map.of(), AiMode.FALLBACK);
		}
		var byId = candidates.stream().collect(Collectors.toMap(ExperienceCard::getId, card -> card));
		List<ExperienceCard> chosen = new ArrayList<>();
		Map<Long, List<String>> rewrites = new LinkedHashMap<>();
		for (Section section : generated.value().sections()) {
			chosen.add(byId.get(section.cardId()));
			rewrites.put(section.cardId(), section.bullets().stream().map(b -> b.text().strip()).distinct().toList());
		}
		return new Selection(chosen, rewrites, AiMode.LLM);
	}

	// JD facts never enter the evidence set. Validate each point against its own cited source.
	private static boolean grounded(Draft draft, Map<Long, Source> sources, int topN) {
		if (draft.sections() == null || draft.sections().isEmpty() || draft.sections().size() > topN) return false;
		Set<Long> selected = new HashSet<>();
		for (Section section : draft.sections()) {
			Source source = sources.get(section.cardId());
			if (source == null || !selected.add(section.cardId()) || section.bullets() == null
					|| section.bullets().isEmpty() || section.bullets().size() > 3) return false;
			for (Bullet bullet : section.bullets()) {
				String text = bullet.text();
				if (bullet.fact() < 1 || bullet.fact() > source.facts().size() || text == null || text.isBlank()
						|| text.contains("\n") || text.length() > 500 || CREDENTIAL.matcher(text).find()) return false;
				String evidence = source.facts().get(bullet.fact() - 1);
				if (!CLAIM.matcher(text).results().allMatch(m -> evidence.contains(m.group()))) return false;
				var numbers = NUMBER.matcher(evidence).results().map(m -> m.group()).collect(Collectors.toSet());
				if (!NUMBER.matcher(text).results().allMatch(m -> numbers.contains(m.group()))) return false;
				if (!SkillExtractor.extractSkills(evidence).containsAll(SkillExtractor.extractSkills(text))) return false;
			}
		}
		return true;
	}
}
