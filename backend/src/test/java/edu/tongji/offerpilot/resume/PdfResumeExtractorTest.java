package edu.tongji.offerpilot.resume;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayOutputStream;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.Test;

class PdfResumeExtractorTest {

	@Test
	void extractsTextFromAValidPdf() throws Exception {
		byte[] pdf;
		try (PDDocument document = new PDDocument()) {
			PDPage page = new PDPage();
			document.addPage(page);
			try (PDPageContentStream content = new PDPageContentStream(document, page)) {
				content.beginText();
				content.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
				content.newLineAtOffset(50, 700);
				content.showText("Java backend internship with Spring Boot");
				content.endText();
			}
			ByteArrayOutputStream output = new ByteArrayOutputStream();
			document.save(output);
			pdf = output.toByteArray();
		}

		PdfResumeExtractor extractor = new PdfResumeExtractor();
		assertThat(extractor.hasPdfHeader(pdf)).isTrue();
		assertThat(extractor.extractText(pdf)).contains("Java backend internship with Spring Boot");
	}

	@Test
	void rejectsMissingPdfHeader() {
		assertThat(new PdfResumeExtractor().hasPdfHeader("plain text".getBytes())).isFalse();
		assertThat(new PdfResumeExtractor().hasPdfHeader(new byte[] {'%', 'P', 'D', 'F'})).isFalse();
	}
}
