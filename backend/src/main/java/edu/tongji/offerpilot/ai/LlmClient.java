package edu.tongji.offerpilot.ai;

public interface LlmClient {

	String completeJson(String systemPrompt, String userPrompt);
}
