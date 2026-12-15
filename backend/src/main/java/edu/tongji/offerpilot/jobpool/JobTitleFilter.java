package edu.tongji.offerpilot.jobpool;

import java.util.List;

public final class JobTitleFilter {

	private static final List<String> EXCLUDED_TITLE_FRAGMENTS = List.of(
			"\u5df2\u62db\u5230",     // filled position
			"\u62db\u8058\u7ed3\u675f",   // recruitment ended
			"\u5df2\u5173\u95ed",     // closed
			"\u4e3e\u62a5",           // reported
			"\u9a97\u5b50",           // scam
			"\u9493\u9c7c"            // phishing
	);

	private JobTitleFilter() {
	}

	public static boolean isExcluded(String title) {
		if (title == null) {
			return false;
		}
		return EXCLUDED_TITLE_FRAGMENTS.stream().anyMatch(title::contains);
	}
}
