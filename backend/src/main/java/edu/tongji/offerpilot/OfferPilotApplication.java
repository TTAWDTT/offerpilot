package edu.tongji.offerpilot;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.jms.annotation.EnableJms;

@SpringBootApplication
@EnableJms
public class OfferPilotApplication {

	public static void main(String[] args) {
		SpringApplication.run(OfferPilotApplication.class, args);
	}
}
