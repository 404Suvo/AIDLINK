/**
 * ==============================================================================
 * PoultryCare — Complete ESP32 IoT Hardware Telemetry & Control Firmware
 *
 * Microcontroller: ESP32 DevKit V1 (30-pin / 38-pin)
 * Integrated Sensors & Peripherals:
 *  1. DHT22 / AM2302            (Temp & Humidity on GPIO4)
 *  2. Capacitive Soil Moisture   (Analog on GPIO34 - ADC1_CH6)
 *  3. MQ-2 Smoke and Gas        (Analog on GPIO35 - ADC1_CH7, 10k/20k divider)
 *  4. BH1750 Ambient Light       (I2C SDA=GPIO21, SCL=GPIO22, 0x23)
 *  5. LM393 Flame Sensor        (Digital Input on GPIO27)
 *  6. 5V Buzzer                 (PN2222A Low-side drive on GPIO25)
 *  7. 16x2 LCD Display          (I2C PCF8574 backpack, 0x27 or 0x3F)
 *
 * Connectivity: 2.4 GHz Wi-Fi + MQTT v3.1.1 (QoS 1 telemetry & commands)
 * ==============================================================================
 */

#include <Arduino.h>
#include "config.h"
#include "wifi_manager.h"
#include "mqtt_manager.h"
#include "sensor_manager.h"
#include "display_manager.h"
#include "buzzer_manager.h"
#include "telemetry_manager.h"

// Subsystem instances
WiFiManager wifi;
MQTTManager mqtt;
SensorManager sensors;
DisplayManager display;
BuzzerManager buzzer;
TelemetryManager telemetry;

// Timing and runtime control
unsigned long lastTelemetryPublishTime = 0;
unsigned long telemetryIntervalMs = DEFAULT_TELEMETRY_INTERVAL_MS;

// Forward declaration of remote command handler
void handleRemoteCommand(const String& cmdId, const String& cmdType, JsonObject& payload);

void setup() {
    Serial.begin(115200);
    delay(500);

    Serial.println();
    Serial.println(F("======================================================"));
    Serial.println(F(" PoultryCare — ESP32 Complete Hardware Firmware v1.0.0"));
    Serial.printf(" Device ID:         %s\n", DEVICE_ID);
    Serial.printf(" Firmware Version:  %s\n", FIRMWARE_VERSION);
    Serial.printf(" Hardware Revision: %s\n", HARDWARE_REVISION);
    Serial.println(F("======================================================"));

    // 1. Initialize Buzzer & Output Protection
    buzzer.begin();
    buzzer.setPattern(BUZZER_PATTERN_SINGLE_BEEP); // Startup chirp

    // 2. Initialize Sensors
    sensors.begin();

    // 3. Initialize LCD Display
    display.begin();

    // 4. Initialize Network Subsystems
    wifi.begin();
    mqtt.begin(handleRemoteCommand);

    Serial.println(F("[SYSTEM] Initialization complete. Entering main runtime loop."));
}

void loop() {
    // 1. Maintain Wi-Fi and MQTT connectivity (Non-blocking)
    wifi.loop();
    if (wifi.isConnected()) {
        mqtt.loop();
    }

    // 2. Service non-blocking buzzer patterns
    buzzer.loop();

    // 3. Continuous sensor acquisition
    SensorReadings currentReadings = sensors.readAll();

    // 4. Mandatory Local Safety Interlock:
    // If flame is detected locally, trigger immediate audible buzzer alert
    // without waiting for cloud or backend confirmation!
    if (currentReadings.flame_detected) {
        buzzer.triggerLocalSafetyAlarm(true);
    } else {
        buzzer.triggerLocalSafetyAlarm(false);
    }

    // 5. Update local LCD display
    display.updateScreen(
        currentReadings.temperature_c,
        currentReadings.humidity_pct,
        currentReadings.light_lux,
        currentReadings.soil_moisture_pct,
        currentReadings.smoke_raw,
        currentReadings.flame_detected,
        buzzer.getState(),
        wifi.isConnected(),
        mqtt.isConnected()
    );

    // 6. Scheduled Telemetry Transmission
    unsigned long now = millis();
    if (now - lastTelemetryPublishTime >= telemetryIntervalMs) {
        lastTelemetryPublishTime = now;

        String timestamp = wifi.getISOTimestamp();
        String jsonPayload = telemetry.buildTelemetryJson(
            currentReadings,
            buzzer.getState(),
            timestamp
        );

        if (mqtt.isConnected()) {
            bool ok = mqtt.publishTelemetry(jsonPayload);
            if (ok) {
                Serial.printf("[TELEMETRY] Sent Seq=%lu | Temp=%.1f C | Hum=%.1f%% | Light=%.0f lux | Soil=%.0f%% | Smoke=%d | Flame=%s\n",
                    telemetry.getSequence(),
                    currentReadings.temperature_c,
                    currentReadings.humidity_pct,
                    currentReadings.light_lux,
                    currentReadings.soil_moisture_pct,
                    currentReadings.smoke_raw,
                    currentReadings.flame_detected ? "YES" : "NO"
                );
            } else {
                Serial.println(F("[TELEMETRY] Failed to publish packet to MQTT broker"));
            }
        } else {
            Serial.println(F("[TELEMETRY] Storing reading (MQTT disconnected - reconnecting)"));
        }
    }
}

/**
 * Handle remote two-way commands from PoultryCare website via MQTT
 * Topic: poultrycare/v1/devices/{device_id}/commands
 */
void handleRemoteCommand(const String& cmdId, const String& cmdType, JsonObject& payload) {
    Serial.printf("[COMMAND] Processing Command ID: %s | Type: %s\n", cmdId.c_str(), cmdType.c_str());

    if (cmdType == "BUZZER_ON" || cmdType == "ALERT_ON") {
        buzzer.setBuzzer(true);
        mqtt.publishCommandAck(cmdId, "EXECUTED", "Alert buzzer activated remotely");
    }
    else if (cmdType == "BUZZER_OFF" || cmdType == "ALERT_OFF") {
        buzzer.setBuzzer(false);
        mqtt.publishCommandAck(cmdId, "EXECUTED", "Alert buzzer silenced remotely");
    }
    else if (cmdType == "BUZZER_BEEP") {
        buzzer.setPattern(BUZZER_PATTERN_SINGLE_BEEP);
        mqtt.publishCommandAck(cmdId, "EXECUTED", "Beep pattern triggered");
    }
    else if (cmdType == "DISPLAY_TEXT" || cmdType == "LCD_TEXT") {
        String line1 = payload["line1"] | "PoultryCare Alert";
        String line2 = payload["line2"] | "Remote Notification";
        int durationMs = payload["duration_ms"] | 8000;

        display.showCustomMessage(line1, line2, durationMs);
        mqtt.publishCommandAck(cmdId, "EXECUTED", "Custom text rendered on LCD");
    }
    else if (cmdType == "SET_INTERVAL") {
        int newIntervalSec = payload["interval_sec"] | 5;
        if (newIntervalSec >= 1 && newIntervalSec <= 3600) {
            telemetryIntervalMs = (unsigned long)newIntervalSec * 1000;
            mqtt.publishCommandAck(cmdId, "EXECUTED", String("Telemetry interval set to ") + newIntervalSec + "s");
        } else {
            mqtt.publishCommandAck(cmdId, "REJECTED", "Interval out of range (1 - 3600 seconds)");
        }
    }
    else if (cmdType == "RESTART" || cmdType == "REBOOT") {
        mqtt.publishCommandAck(cmdId, "EXECUTED", "ESP32 restarting in 1 second");
        delay(1000);
        ESP.restart();
    }
    else {
        Serial.printf("[COMMAND] Unknown or unsupported command type: %s\n", cmdType.c_str());
        mqtt.publishCommandAck(cmdId, "REJECTED", "Unsupported command type");
    }
}
