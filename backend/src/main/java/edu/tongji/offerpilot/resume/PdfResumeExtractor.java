package edu.tongji.offerpilot.resume;

import java.io.IOException;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Component;

@Component
public class PdfResumeExtractor {

	public boolean hasPdfHeader(byte[] content) {
		if (content == null || content.length < 5) {
			return false;
		}
		byte[] header = new byte[] {0x25, 0x50, 0x44, 0x46, 0x2D};
		for (int i = 0; i < header.length; i++) {
			if (content[i] != header[i]) {
				return false;
			}
		}
		return true;
	}

	public String extractText(byte[] content) throws IOException {
		try (PDDocument document = Loader.loadPDF(content)) {
			return new PDFTextStripper().getText(document);
		}
	}
}
