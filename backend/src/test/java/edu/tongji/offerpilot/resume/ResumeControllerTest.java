package edu.tongji.offerpilot.resume;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.nullable;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import edu.tongji.offerpilot.jms.AsyncJobAcceptedResponse;
import edu.tongji.offerpilot.shared.entity.AsyncJob;
import edu.tongji.offerpilot.shared.error.BadRequestException;
import edu.tongji.offerpilot.shared.jms.AsyncJobDispatcher;
import edu.tongji.offerpilot.shared.model.AsyncJobStatus;
import edu.tongji.offerpilot.shared.model.AsyncJobType;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockMultipartFile;

class ResumeControllerTest {

	private final AsyncJobDispatcher dispatcher = mock(AsyncJobDispatcher.class);

	private final PdfResumeExtractor pdfResumeExtractor = mock(PdfResumeExtractor.class);

	private ResumeController controller;

	@BeforeEach
	void setUp() {
		when(dispatcher.enqueueResumeParse(eq("default"), anyString(), nullable(String.class)))
				.thenReturn(acceptedJob());
		controller = new ResumeController(dispatcher, pdfResumeExtractor);
	}

	@Test
	void acceptsTextWithTwentyCodePointsIncludingSurrogatePairs() {
		String rawText = "\uD83D\uDE00".repeat(20);

		ResponseEntity<AsyncJobAcceptedResponse> response =
				controller.parseText(new ResumeTextParseRequest(rawText, "  manual  "));

		assertThat(response.getStatusCode().value()).isEqualTo(202);
		assertThat(response.getBody()).isEqualTo(
				new AsyncJobAcceptedResponse("job-1", AsyncJobType.RESUME_PARSE, AsyncJobStatus.QUEUED));
		verify(dispatcher).enqueueResumeParse("default", rawText, "manual");
	}

	@Test
	void rejectsTextShorterThanTwentyCodePoints() {
		assertThatThrownBy(() -> controller.parseText(new ResumeTextParseRequest("short text", null)))
				.isInstanceOf(BadRequestException.class);
		verifyNoInteractions(dispatcher);
	}

	@Test
	void rejectsTextLongerThanThirtyThousandCodePoints() {
		String rawText = "a".repeat(30_001);

		assertThatThrownBy(() -> controller.parseText(new ResumeTextParseRequest(rawText, null)))
				.isInstanceOf(BadRequestException.class);
		verifyNoInteractions(dispatcher);
	}

	@Test
	void acceptsPdfAndDispatchesExtractedText() throws Exception {
		byte[] content = "%PDF-1.4 fake".getBytes(StandardCharsets.US_ASCII);
		MockMultipartFile file = new MockMultipartFile("file", "my-resume.pdf", "application/pdf", content);
		when(pdfResumeExtractor.hasPdfHeader(any(byte[].class))).thenReturn(true);
		when(pdfResumeExtractor.extractText(any(byte[].class))).thenReturn("  Extracted resume text  ");

		ResponseEntity<AsyncJobAcceptedResponse> response = controller.parsePdf(file);

		assertThat(response.getStatusCode().value()).isEqualTo(202);
		verify(dispatcher).enqueueResumeParse("default", "Extracted resume text", "my-resume.pdf");
	}

	@Test
	void rejectsEmptyPdf() {
		MockMultipartFile file = new MockMultipartFile("file", "resume.pdf", "application/pdf", new byte[0]);

		assertThatThrownBy(() -> controller.parsePdf(file)).isInstanceOf(BadRequestException.class);
		verifyNoInteractions(dispatcher);
	}

	@Test
	void rejectsPdfWithoutHeader() {
		byte[] content = "not a pdf".getBytes(StandardCharsets.US_ASCII);
		MockMultipartFile file = new MockMultipartFile("file", "resume.pdf", "application/pdf", content);
		when(pdfResumeExtractor.hasPdfHeader(any(byte[].class))).thenReturn(false);

		assertThatThrownBy(() -> controller.parsePdf(file)).isInstanceOf(BadRequestException.class);
		verifyNoInteractions(dispatcher);
	}

	@Test
	void rejectsPdfExceedingFiveMegabytes() {
		byte[] content = new byte[5_242_881];
		System.arraycopy("%PDF-".getBytes(StandardCharsets.US_ASCII), 0, content, 0, 5);
		MockMultipartFile file = new MockMultipartFile("file", "resume.pdf", "application/pdf", content);

		assertThatThrownBy(() -> controller.parsePdf(file)).isInstanceOf(BadRequestException.class);
		verifyNoInteractions(dispatcher);
	}

	@Test
	void rejectsPdfWithNoExtractableText() throws Exception {
		byte[] content = "%PDF-1.4 fake".getBytes(StandardCharsets.US_ASCII);
		MockMultipartFile file = new MockMultipartFile("file", "resume.pdf", "application/pdf", content);
		when(pdfResumeExtractor.hasPdfHeader(any(byte[].class))).thenReturn(true);
		when(pdfResumeExtractor.extractText(any(byte[].class))).thenReturn("   ");

		assertThatThrownBy(() -> controller.parsePdf(file)).isInstanceOf(BadRequestException.class);
		verifyNoInteractions(dispatcher);
	}

	private AsyncJob acceptedJob() {
		AsyncJob job = new AsyncJob();
		job.setId("job-1");
		job.setJobType(AsyncJobType.RESUME_PARSE);
		job.setStatus(AsyncJobStatus.QUEUED);
		return job;
	}
}
