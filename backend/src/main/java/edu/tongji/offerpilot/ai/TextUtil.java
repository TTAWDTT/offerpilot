package edu.tongji.offerpilot.ai;

import java.util.ArrayList;
import java.util.List;

public final class TextUtil {

	private TextUtil() {
	}

	public static int codePointLength(String value) {
		return value == null ? 0 : value.codePointCount(0, value.length());
	}

	public static String trimToNull(String value) {
		if (value == null) {
			return null;
		}
		String trimmed = value.trim();
		return trimmed.isEmpty() ? null : trimmed;
	}

	public static String truncate(String value, int maxCodePoints) {
		if (value == null || maxCodePoints <= 0) {
			return null;
		}
		if (codePointLength(value) <= maxCodePoints) {
			return value;
		}
		int end = value.offsetByCodePoints(0, maxCodePoints);
		return value.substring(0, end);
	}

	public static String truncateTrimmed(String value, int maxCodePoints) {
		String trimmed = trimToNull(value);
		return trimmed == null ? null : truncate(trimmed, maxCodePoints);
	}

	public static List<String> truncateTrimmedList(List<String> values, int maxItems, int maxCodePoints) {
		if (values == null || values.isEmpty() || maxItems <= 0) {
			return List.of();
		}
		List<String> result = new ArrayList<>();
		for (String value : values) {
			String trimmed = truncateTrimmed(value, maxCodePoints);
			if (trimmed != null) {
				result.add(trimmed);
				if (result.size() == maxItems) {
					break;
				}
			}
		}
		return List.copyOf(result);
	}
}
