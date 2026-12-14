package edu.tongji.offerpilot.shared.error;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;

public record ApiError(
		String code,
		String message,
		List<String> details,
		OffsetDateTime timestamp
) {

	public static ApiError of(String code, String message, List<String> details) {
		return new ApiError(code, message, details == null ? List.of() : List.copyOf(details), OffsetDateTime.now(ZoneOffset.UTC));
	}
}
