package edu.tongji.offerpilot.resume;

import edu.tongji.offerpilot.ai.TextUtil;
import edu.tongji.offerpilot.jms.AsyncJobAcceptedResponse;
import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.jms.AsyncJobDispatcher;
import java.io.IOException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/resumes")
public class ResumeController {

	private static final String WORKSPACE_ID = "default";

	private static final long MAX_PDF_BYTES = 5_242_880L;

	private static final int MIN_TEXT_CODE_POINTS = 20;

	private static final int MAX_TEXT_CODE_POINTS = 30_000;

	private final AsyncJobDispatcher asyncJobDispatcher;

	private final PdfResumeExtractor pdfResumeExtractor;

	public ResumeController(AsyncJobDispatcher asyncJobDispatcher, PdfResumeExtractor pdfResumeExtractor) {
		this.asyncJobDispatcher = asyncJobDispatcher;
		this.pdfResumeExtractor = pdfResumeExtractor;
	}

	@PostMapping("/parse-text")
	public ResponseEntity<AsyncJobAcceptedResponse> parseText(
			@RequestBody(required = false) ResumeTextParseRequest request
	) {
		if (request == null) {
			throw new BadRequestException("Request body is required");
		}
		String rawText = request.rawText();
		if (rawText == null) {
			throw new BadRequestException("rawText is required");
		}
		String trimmed = rawText.trim();
		int codePoints = TextUtil.codePointLength(trimmed);
		if (codePoints < MIN_TEXT_CODE_POINTS || codePoints > MAX_TEXT_CODE_POINTS) {
			throw new BadRequestException(
					"rawText must contain between 20 and 30000 Unicode code points",
					List.of("rawText length in code points: " + codePoints));
		}
		String sourceLabel = request.sourceLabel();
		if (sourceLabel != null) {
			sourceLabel = sourceLabel.trim();
			if (sourceLabel.isEmpty()) {
				sourceLabel = null;
			} else if (TextUtil.codePointLength(sourceLabel) > 120) {
				throw new BadRequestException("sourceLabel must be at most 120 Unicode code points");
			}
		}
		AsyncJob job = asyncJobDispatcher.enqueueResumeParse(WORKSPACE_ID, trimmed, sourceLabel);
		return accepted(job);
	}

	@PostMapping(value = "/parse-pdf", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public ResponseEntity<AsyncJobAcceptedResponse> parsePdf(
			@RequestParam(value = "file", required = false) MultipartFile file
	) {
		if (file == null || file.getSize() == 0) {
			throw new BadRequestException("A non-empty PDF file is required");
		}
		if (file.getSize() > MAX_PDF_BYTES) {
			throw new BadRequestException("Uploaded file exceeds maximum allowed size of 5 MB");
		}
		byte[] content;
		try {
			content = file.getBytes();
		} catch (IOException ex) {
			throw new BadRequestException("Uploaded file could not be read");
		}
		if (!pdfResumeExtractor.hasPdfHeader(content)) {
			throw new BadRequestException("Uploaded file is not a valid PDF");
		}
		String extracted;
		try {
			extracted = pdfResumeExtractor.extractText(content);
		} catch (IOException | RuntimeException ex) {
			throw new BadRequestException("Uploaded PDF could not be parsed or is password protected");
		}
		if (extracted == null || extracted.isBlank()) {
			throw new BadRequestException("Uploaded PDF contains no extractable text");
		}
		String sourceLabel = safeSourceLabel(file.getOriginalFilename());
		AsyncJob job = asyncJobDispatcher.enqueueResumeParse(WORKSPACE_ID, extracted.trim(), sourceLabel);
		return accepted(job);
	}

	private ResponseEntity<AsyncJobAcceptedResponse> accepted(AsyncJob job) {
		return ResponseEntity.status(HttpStatus.ACCEPTED)
				.body(new AsyncJobAcceptedResponse(job.getId(), job.getJobType(), job.getStatus()));
	}

	private static String safeSourceLabel(String originalFilename) {
		if (originalFilename == null || originalFilename.isBlank()) {
			return "resume.pdf";
		}
		String name = originalFilename.trim();
		int lastSeparator = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
		if (lastSeparator >= 0) {
			name = name.substring(lastSeparator + 1);
		}
		if (name.isBlank()) {
			return "resume.pdf";
		}
		return TextUtil.truncate(name, 120);
	}
}
