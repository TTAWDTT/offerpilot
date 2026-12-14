package edu.tongji.offerpilot.shared.config;

import edu.tongji.offerpilot.shared.jms.JmsQueues;
import org.apache.activemq.artemis.api.core.SimpleString;
import org.apache.activemq.artemis.core.settings.impl.AddressSettings;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.jms.artemis.ArtemisConfigurationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class ArtemisEmbeddedConfig {

	@Bean
	@ConditionalOnProperty(name = "spring.artemis.mode", havingValue = "embedded", matchIfMissing = true)
	ArtemisConfigurationCustomizer offerPilotArtemisCustomizer(
			@Value("${offerpilot.jms.max-delivery-attempts:3}") int maxDeliveryAttempts,
			@Value("${offerpilot.jms.redelivery-delay-ms:250}") long redeliveryDelayMs
	) {
		return configuration -> {
			AddressSettings settings = new AddressSettings();
			settings.setDeadLetterAddress(SimpleString.toSimpleString(JmsQueues.DEAD_LETTER));
			settings.setMaxDeliveryAttempts(maxDeliveryAttempts);
			settings.setRedeliveryDelay(redeliveryDelayMs);
			configuration.addAddressSetting("offerpilot.#", settings);
		};
	}
}
