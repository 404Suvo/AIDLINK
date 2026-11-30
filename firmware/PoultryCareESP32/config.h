/**
 * PoultryCare ESP32 Hardware Integration Firmware
 * Central Configuration File (config.h.example)
 *
 * Instructions:
 * 1. Copy this file to "config.h" in the same directory.
 * 2. Edit "config.h" with your local Wi-Fi SSID, password, and computer/server LAN IP.
 * 3. Never commit "config.h" containing real network passwords to version control.
 */

#ifndef POULTRYCARE_CONFIG_H
#define POULTRYCARE_CONFIG_H

// ==============================================================================
// 1. Device Identity & Firmware Metadata
// ==============================================================================
#define DEVICE_ID             "esp32-devkit-001"
#define FIRMWARE_VERSION      "1.0.0"
#define HARDWARE_REVISION     "ESP32_DEVKIT_V1_R1"

// ==============================================================================
// 2. Wi-Fi Configuration (2.4 GHz Required)
// ==============================================================================
#define WIFI_SSID             "TECB-Faculty"
#define WIFI_PASSWORD         "Tbansyi$321"
#define WIFI_RECONNECT_MS     5000     // Non-blocking Wi-Fi retry interval

// ==============================================================================
// 3. MQTT Broker Settings
// NOTE: Use your server/computer LAN IP (e.g., 192.168.1.50). Never use localhost or 127.0.0.1!
// ==============================================================================
#define MQTT_SERVER           "10.10.245.36"    // <-- Your PC's Local IP
#define MQTT_PORT             1883
#define MQTT_USER             ""
#define MQTT_PASSWORD         ""
#define MQTT_KEEP_ALIVE_SEC   60
#define MQTT_BUFFER_SIZE      1024

// Topic Templates
#define TOPIC_TELEMETRY       "poultrycare/v1/devices/" DEVICE_ID "/telemetry"
#define TOPIC_AVAILABILITY    "poultrycare/v1/devices/" DEVICE_ID "/availability"
#define TOPIC_COMMANDS        "poultrycare/v1/devices/" DEVICE_ID "/commands"
#define TOPIC_COMMAND_ACK     "poultrycare/v1/devices/" DEVICE_ID "/command-ack"

// ==============================================================================
// 4. GPIO Pin Mapping
// ==============================================================================
// Digital Sensors
#define PIN_DHT22             4        // Digital 1-Wire DATA (pull-up required)
#define DHT_TYPE              DHT22    // DHT22 / AM2302
#define PIN_FLAME_DO          27       // LM393 Digital Output (Active LOW by default)
#define FLAME_ACTIVE_LOW      true     // true if LOW = flame detected

// Analog Sensors (Must use ADC1 pins while Wi-Fi is active)
#define PIN_SOIL_AO           34       // ADC1_CH6 (Input only)
#define PIN_MQ2_AO            35       // ADC1_CH7 (Input only, with 10k/20k voltage divider)

// I2C Hardware Bus
#define PIN_I2C_SDA           21       // Shared SDA for BH1750 and 16x2 LCD
#define PIN_I2C_SCL           22       // Shared SCL for BH1750 and 16x2 LCD
#define LCD_I2C_ADDR          0x27     // Fallback LCD address (0x27 or 0x3F)
#define LCD_COLS              16
#define LCD_ROWS              2

// Output Devices
#define PIN_BUZZER            25       // PN2222A Transistor Base Drive (via 1k resistor)

// ==============================================================================
// 5. Sensor Timing & Calibration Settings
// ==============================================================================
#define DEFAULT_TELEMETRY_INTERVAL_MS  5000    // 5 seconds reporting interval
#define MQ2_WARMUP_TIME_MS             30000   // 30 seconds initial stabilization

// Capacitive Soil Moisture Reference ADC Values (0-4095 on 12-bit ADC)
#define SOIL_ADC_DRY_AIR               3200    // Measured raw ADC in dry air (0% moisture)
#define SOIL_ADC_WET_WATER             1400    // Measured raw ADC immersed in water (100% moisture)

// NTP Server Settings (UTC Timestamping)
#define NTP_SERVER_1          "pool.ntp.org"
#define NTP_SERVER_2          "time.nist.gov"
#define GMT_OFFSET_SEC        0        // UTC 0 offset for standardized backend ingestion
#define DAYLIGHT_OFFSET_SEC   0

#endif // POULTRYCARE_CONFIG_H
