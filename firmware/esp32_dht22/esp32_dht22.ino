/**
 * ==============================================================================
 * PoultryCare — ESP32 DevKit V1 + DHT22 Telemetry Firmware
 *
 * Microcontroller: ESP32 DevKit V1 / ESP-WROOM-32
 * Sensor: DHT22 (Temperature & Relative Humidity)
 * Protocol: MQTT v3.1.1 over Wi-Fi
 *
 * Topic: poultrycare/v1/devices/{device_id}/telemetry
 * ==============================================================================
 */

#include <WiFi.h>
#include <PubSubClient.h>
#include <DHT.h>
#include <ArduinoJson.h>

// Attempt to load private credentials from config.h
#if __has_include("config.h")
  #include "config.h"
#else
  #include "config.h.example"
  #warning "Using config.h.example defaults. Please copy config.h.example to config.h and set credentials!"
#endif

// Hardware instances
DHT dht(DHT_PIN, DHT_TYPE);
WiFiClient espClient;
PubSubClient mqttClient(espClient);

// Operational state
unsigned long lastPublishTime = 0;
unsigned long sequenceCounter = 0;
char topicBuffer[128];

void setupWiFi() {
  delay(100);
  Serial.println();
  Serial.print("[WIFI] Connecting to SSID: ");
  Serial.println(WIFI_SSID);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 30) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println();
    Serial.print("[WIFI] Connected! Assigned IP address: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println();
    Serial.println("[WIFI] Connection timed out. Will retry in loop.");
  }
}

void reconnectMQTT() {
  while (!mqttClient.connected()) {
    Serial.print("[MQTT] Attempting connection to broker at ");
    Serial.print(MQTT_SERVER);
    Serial.print(":");
    Serial.print(MQTT_PORT);
    Serial.print(" as client '");
    Serial.print(DEVICE_ID);
    Serial.println("'...");

    bool connected = false;
    if (strlen(MQTT_USER) > 0) {
      connected = mqttClient.connect(DEVICE_ID, MQTT_USER, MQTT_PASSWORD);
    } else {
      connected = mqttClient.connect(DEVICE_ID);
    }

    if (connected) {
      Serial.println("[MQTT] Successfully connected to broker!");
    } else {
      Serial.print("[MQTT] Failed, rc=");
      Serial.print(mqttClient.state());
      Serial.println(". Retrying in 5 seconds...");
      delay(5000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("=================================================");
  Serial.println(" PoultryCare — ESP32 + DHT22 Firmware v1.0.0     ");
  Serial.println(" Device ID: " DEVICE_ID);
  Serial.print(" DHT Data Pin: GPIO");
  Serial.println(DHT_PIN);
  Serial.println("=================================================");

  dht.begin();
  setupWiFi();

  mqttClient.setServer(MQTT_SERVER, MQTT_PORT);
  snprintf(topicBuffer, sizeof(topicBuffer), "poultrycare/v1/devices/%s/telemetry", DEVICE_ID);
}

void loop() {
  // 1. Maintain Wi-Fi and MQTT connectivity
  if (WiFi.status() != WL_CONNECTED) {
    setupWiFi();
  }
  if (!mqttClient.connected()) {
    reconnectMQTT();
  }
  mqttClient.loop();

  // 2. Periodic sensor reading and publication
  unsigned long now = millis();
  if (now - lastPublishTime >= PUBLISH_INTERVAL_MS) {
    lastPublishTime = now;

    // Read temperature and humidity from DHT22
    float humidity = dht.readHumidity();
    float temperature = dht.readTemperature(); // Celsius

    // Validate sensor readings (detect NaN or sensor disconnect)
    if (isnan(humidity) || isnan(temperature)) {
      Serial.println("[SENSOR ERROR] Failed to read from DHT22 sensor! Check wiring and pull-up resistor.");
      return;
    }

    sequenceCounter++;

    // Construct telemetry JSON packet
    StaticJsonDocument<256> doc;
    doc["schema_version"] = 1;
    doc["device_id"] = DEVICE_ID;
    doc["sequence"] = sequenceCounter;
    doc["temperature_c"] = serialized(String(temperature, 1));
    doc["humidity_pct"] = serialized(String(humidity, 1));

    char jsonBuffer[256];
    serializeJson(doc, jsonBuffer);

    // Publish to topic
    if (mqttClient.publish(topicBuffer, jsonBuffer)) {
      Serial.print("[TELEMETRY PUBLISHED] Topic: ");
      Serial.println(topicBuffer);
      Serial.print("[PAYLOAD] ");
      Serial.println(jsonBuffer);
    } else {
      Serial.println("[MQTT ERROR] Failed to publish message to broker.");
    }
  }
}
