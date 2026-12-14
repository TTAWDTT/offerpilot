package edu.tongji.offerpilot.shared.util;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class JsonCodec {

	private static final TypeReference<List<String>> STRING_LIST_TYPE = new TypeReference<>() {};
	private static final TypeReference<List<Long>> LONG_LIST_TYPE = new TypeReference<>() {};

	private final ObjectMapper objectMapper;

	public JsonCodec(ObjectMapper objectMapper) {
		this.objectMapper = objectMapper;
	}

	public String toJson(Object value) {
		try {
			return objectMapper.writeValueAsString(value);
		} catch (JsonProcessingException ex) {
			throw new IllegalStateException("Failed to serialize JSON payload", ex);
		}
	}

	public <T> T fromJson(String json, Class<T> targetType) {
		try {
			return objectMapper.readValue(json, targetType);
		} catch (JsonProcessingException ex) {
			throw new IllegalArgumentException("Failed to parse JSON into " + targetType.getSimpleName(), ex);
		}
	}

	public <T> T fromJson(String json, TypeReference<T> typeRef) {
		try {
			return objectMapper.readValue(json, typeRef);
		} catch (JsonProcessingException ex) {
			throw new IllegalArgumentException("Failed to parse typed JSON payload", ex);
		}
	}

	public List<String> readStringList(String json) {
		if (json == null || json.isBlank()) {
			return List.of();
		}
		return fromJson(json, STRING_LIST_TYPE);
	}

	public List<Long> readLongList(String json) {
		if (json == null || json.isBlank()) {
			return List.of();
		}
		return fromJson(json, LONG_LIST_TYPE);
	}
}
