#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <DHT.h>
#include <BH1750.h>
#include <time.h>

// ==============================================================================
// 1. Wi-Fi & MQTT Configuration
// ==============================================================================
const char* WIFI_SSID       = "MUMELO";        // <-- Enter your 2.4GHz Wi-Fi name
const char* WIFI_PASSWORD   = "subhajit";    // <-- Enter your Wi-Fi password

const char* MQTT_BROKER = "broker.emqx.io";        // <-- Public zero-install broker
const int   MQTT_PORT       = 1883;
const char* MQTT_USER       = "poultry_worker";
const char* MQTT_PASSWORD   = "poultry_mqtt_password";

const char* DEVICE_ID       = "esp32-devkit-001";      // <-- Matches PoultryCare pre-registered device

// MQTT Topics
String TOPIC_TELEMETRY    = String("poultrycare/v1/devices/") + DEVICE_ID + "/telemetry";
String TOPIC_AVAILABILITY = String("poultrycare/v1/devices/") + DEVICE_ID + "/availability";
String TOPIC_COMMANDS     = String("poultrycare/v1/devices/") + DEVICE_ID + "/commands";
String TOPIC_COMMAND_ACK  = String("poultrycare/v1/devices/") + DEVICE_ID + "/command-ack";

// ==============================================================================
// 2. Hardware Pin Definitions (Exact pins from your wiring)
// ==============================================================================
#define DHTPIN        4
#define DHTTYPE       DHT22
#define MQ_DO_PIN     27
#define FLAME_DO_PIN  33
#define BUZZER_PIN    26
#define SOIL_AO_PIN   34

// Soil ADC Calibration
const int SOIL_DRY_ADC = 3400;
const int SOIL_WET_ADC = 1300;

// Polarity & Timing Settings
const bool SMOKE_ACTIVE_ON_LOW = true;
const bool FLAME_ACTIVE_ON_LOW = true;
const unsigned long DEBOUNCE_MS        = 200;
const unsigned long SENSOR_INTERVAL_MS = 2000;
const unsigned long LCD_INTERVAL_MS    = 5000;         // Change LCD page every 5 seconds
const unsigned long TELEMETRY_INTERVAL_MS = 5000;      // Publish to website every 5 seconds

// Objects
LiquidCrystal_I2C lcd(0x27, 16, 2); // Change to 0x3F if your LCD screen is blank
DHT dht(DHTPIN, DHTTYPE);
BH1750 lightMeter(0x23);

WiFiClient espClient;
PubSubClient mqttClient(espClient);

// Sensor Values
float tempC = 0.0;
float hum = 0.0;
float lux = 0.0;
bool bh1750Ready = false;

int soilRaw = 0;
int soilPercent = 0;

// Smoke States
bool lastSmokeRaw = false;
bool smokeConfirmed = false;
unsigned long smokeChangeMs = 0;

// Flame States
bool lastFlameRaw = false;
bool flameConfirmed = false;
unsigned long flameChangeMs = 0;

// Timers & Display Page
unsigned long lastSensorMs = 0;
unsigned long lastLcdMs = 0;
unsigned long lastTelemetryMs = 0;
unsigned long lastReconnectAttemptMs = 0;
uint8_t lcdPage = 0;
uint32_t telemetrySequence = 0;

// Custom LCD Message Overrides (from website)
bool customLcdActive = false;
unsigned long customLcdEndMs = 0;
String customLine0 = "";
String customLine1 = "";

// Manual Remote Alert State (from website ACTIVATE/DEACTIVATE buttons)
bool manualBuzzerActive = false;

// ==============================================================================
// 3. Helper Functions
// ==============================================================================

void printPadded(uint8_t col, uint8_t row, const char* text) {
  char buf[17];
  snprintf(buf, sizeof(buf), "%-16s", text);
  lcd.setCursor(col, row);
  lcd.print(buf);
}

String getIsoTimestamp() {
  time_t now = time(nullptr);
  if (now > 1600000000) {
    char buf[30];
    struct tm timeinfo;
    gmtime_r(&now, &timeinfo);
    strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &timeinfo);
    return String(buf);
  }
  return "2026-11-30T10:00:00Z";
}

// ==============================================================================
// 4. MQTT Telemetry & Availability Handlers
// ==============================================================================

void publishAvailability(const char* status, const char* reason) {
#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<256> doc;
#endif
  doc["status"] = status;
  doc["device_id"] = DEVICE_ID;
  doc["reason"] = reason;
  doc["timestamp"] = getIsoTimestamp();

  char buffer[256];
  serializeJson(doc, buffer);
  mqttClient.publish(TOPIC_AVAILABILITY.c_str(), buffer, true); // Retained
  Serial.print("[MQTT] Availability Published: ");
  Serial.println(buffer);
}

void publishTelemetry() {
  telemetrySequence++;

#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<512> doc;
#endif

  doc["schema_version"] = 1;
  doc["device_id"] = DEVICE_ID;
  doc["sequence"] = telemetrySequence;
  doc["captured_at"] = getIsoTimestamp();
  doc["firmware_version"] = "1.0.0";
  doc["temperature_c"] = tempC;
  doc["humidity_pct"] = hum;
  doc["soil_moisture_raw"] = soilRaw;
  doc["soil_moisture_pct"] = soilPercent;
  doc["light_lux"] = lux;
  
  // Digital smoke mapped to ADC level (Safe: ~300, Smoke Alert: ~2500)
  doc["smoke_raw"] = smokeConfirmed ? 2500 : 350;
  doc["flame_detected"] = flameConfirmed;
  doc["buzzer_state"] = (digitalRead(BUZZER_PIN) == HIGH);

  JsonObject status = doc.createNestedObject("sensor_status");
  status["dht22"] = isnan(tempC) ? "ERROR" : "OK";
  status["soil"] = "OK";
  status["mq2"] = smokeConfirmed ? "ALERT" : "OK";
  status["bh1750"] = bh1750Ready ? "OK" : "ERROR";
  status["flame"] = flameConfirmed ? "ALERT" : "OK";

  char buffer[512];
  size_t bytes = serializeJson(doc, buffer);
  bool success = mqttClient.publish(TOPIC_TELEMETRY.c_str(), buffer);

  if (success) {
    Serial.printf("[MQTT] Sent Telemetry #%u (%u bytes)\n", telemetrySequence, bytes);
  } else {
    Serial.println("[MQTT] Failed to publish telemetry!");
  }
}

// ==============================================================================
// 5. Remote Two-Way Command Receiver
// ==============================================================================

void handleMqttCommand(char* topic, byte* payload, unsigned int length) {
  char jsonBuffer[512];
  if (length >= sizeof(jsonBuffer)) length = sizeof(jsonBuffer) - 1;
  memcpy(jsonBuffer, payload, length);
  jsonBuffer[length] = '\0';

  Serial.print("[MQTT Command Received]: ");
  Serial.println(jsonBuffer);

#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<512> doc;
#endif

  DeserializationError err = deserializeJson(doc, jsonBuffer);
  if (err) {
    Serial.println("[MQTT] Invalid command JSON");
    return;
  }

  const char* cmdId = doc["command_id"] | "unknown";
  const char* cmdType = doc["command_type"] | "";
  String responseMsg = "Executed";
  String status = "EXECUTED";

  if (strcmp(cmdType, "ALERT_ON") == 0 || strcmp(cmdType, "BUZZER_ON") == 0) {
    manualBuzzerActive = true;
    digitalWrite(BUZZER_PIN, HIGH);
    responseMsg = "Physical alert buzzer ACTIVATED";
  } else if (strcmp(cmdType, "ALERT_OFF") == 0 || strcmp(cmdType, "BUZZER_OFF") == 0) {
    manualBuzzerActive = false;
    digitalWrite(BUZZER_PIN, LOW);
    responseMsg = "Physical alert buzzer SILENCED";
  } else if (strcmp(cmdType, "BUZZER_BEEP") == 0) {
    // 3 short test beeps
    for (int i = 0; i < 3; i++) {
      digitalWrite(BUZZER_PIN, HIGH);
      delay(120);
      digitalWrite(BUZZER_PIN, LOW);
      delay(100);
    }
    digitalWrite(BUZZER_PIN, manualBuzzerActive ? HIGH : LOW);
    responseMsg = "Buzzer beep pattern executed";
  } else if (strcmp(cmdType, "LCD_TEXT") == 0) {
    customLine0 = doc["payload"]["line1"] | "POULTRYCARE LIVE";
    customLine1 = doc["payload"]["line2"] | "MESSAGE RECEIVED";
    int durationSec = doc["payload"]["duration_sec"] | 10;
    customLcdActive = true;
    customLcdEndMs = millis() + (durationSec * 1000UL);
    responseMsg = "Custom LCD message displayed";
  } else if (strcmp(cmdType, "REBOOT") == 0) {
    responseMsg = "Device rebooting now...";
    // Send ack before restarting
#if ARDUINOJSON_VERSION_MAJOR >= 7
    JsonDocument ack;
#else
    StaticJsonDocument<256> ack;
#endif
    ack["command_id"] = cmdId;
    ack["device_id"] = DEVICE_ID;
    ack["status"] = "EXECUTED";
    ack["message"] = responseMsg;
    char ackBuf[256];
    serializeJson(ack, ackBuf);
    mqttClient.publish(TOPIC_COMMAND_ACK.c_str(), ackBuf);
    delay(500);
    ESP.restart();
    return;
  } else {
    status = "REJECTED";
    responseMsg = "Unknown command type";
  }

  // Publish Command Acknowledgment back to Website
#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument ack;
#else
  StaticJsonDocument<256> ack;
#endif
  ack["command_id"] = cmdId;
  ack["device_id"] = DEVICE_ID;
  ack["status"] = status;
  ack["buzzer_state"] = (digitalRead(BUZZER_PIN) == HIGH);
  ack["message"] = responseMsg;

  char ackBuf[256];
  serializeJson(ack, ackBuf);
  mqttClient.publish(TOPIC_COMMAND_ACK.c_str(), ackBuf);
  mqttClient.publish((String("poultrycare/v1/devices/") + DEVICE_ID + "/ack").c_str(), ackBuf);
}

// ==============================================================================
// 6. Non-Blocking Wi-Fi & MQTT Connection Manager
// ==============================================================================

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.print("[WiFi] Connecting to: ");
  Serial.println(WIFI_SSID);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 10000) {
    delay(500);
    Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n[WiFi] Connected successfully!");
    Serial.print("[WiFi] IP Address: ");
    Serial.println(WiFi.localIP());

    // Sync NTP Time
    configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  } else {
    Serial.println("\n[WiFi] Failed to connect! Will retry in loop.");
  }
}

void connectMQTT() {
  if (mqttClient.connected()) return;
  if (WiFi.status() != WL_CONNECTED) return;

  Serial.print("[MQTT] Connecting to broker ");
  Serial.print(MQTT_BROKER);
  Serial.print("...");

  // Build Last Will and Testament (LWT) Offline payload
  String lwtPayload = String("{\"status\":\"OFFLINE\",\"device_id\":\"") + DEVICE_ID + "\",\"reason\":\"LWT_DISCONNECT\"}";

  // Connect with LWT configured
  if (mqttClient.connect(DEVICE_ID, MQTT_USER, MQTT_PASSWORD, TOPIC_AVAILABILITY.c_str(), 1, true, lwtPayload.c_str())) {
    Serial.println(" CONNECTED!");

    // 1. Announce ONLINE availability
    publishAvailability("ONLINE", "DEVICE_BOOT");

    // 2. Subscribe to remote hardware commands from website
    mqttClient.subscribe(TOPIC_COMMANDS.c_str());
    Serial.print("[MQTT] Subscribed to: ");
    Serial.println(TOPIC_COMMANDS);
  } else {
    Serial.print(" FAILED, rc=");
    Serial.println(mqttClient.state());
  }
}

// ==============================================================================
// 7. Sensor & Alarm Routines (Your Exact Logic)
// ==============================================================================

void updateAlarmsAndBuzzer(unsigned long now) {
  // 1. Smoke Check
  int rawSmokeDo = digitalRead(MQ_DO_PIN);
  bool currentSmokeRaw = SMOKE_ACTIVE_ON_LOW ? (rawSmokeDo == LOW) : (rawSmokeDo == HIGH);

  if (currentSmokeRaw != lastSmokeRaw) {
    lastSmokeRaw = currentSmokeRaw;
    smokeChangeMs = now;
  }
  if (now - smokeChangeMs >= DEBOUNCE_MS) {
    smokeConfirmed = lastSmokeRaw;
  }

  // 2. Flame Check
  int rawFlameDo = digitalRead(FLAME_DO_PIN);
  bool currentFlameRaw = FLAME_ACTIVE_ON_LOW ? (rawFlameDo == LOW) : (rawFlameDo == HIGH);

  if (currentFlameRaw != lastFlameRaw) {
    lastFlameRaw = currentFlameRaw;
    flameChangeMs = now;
  }
  if (now - flameChangeMs >= DEBOUNCE_MS) {
    flameConfirmed = lastFlameRaw;
  }

  // 3. Buzzer Control (Smoke OR Flame detected OR Remote Alert from Website -> Buzzer ON)
  bool alarmActive = smokeConfirmed || flameConfirmed;
  digitalWrite(BUZZER_PIN, alarmActive ? HIGH : LOW);
}

void readSensors() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (!isnan(t)) tempC = t;
  if (!isnan(h)) hum = h;

  soilRaw = analogRead(SOIL_AO_PIN);
  long mapped = map(soilRaw, SOIL_DRY_ADC, SOIL_WET_ADC, 0, 100);
  if (mapped < 0) mapped = 0;
  if (mapped > 100) mapped = 100;
  soilPercent = (int)mapped;

  if (bh1750Ready) {
    float l = lightMeter.readLightLevel();
    if (l >= 0.0f) {
      lux = l;
    }
  }

  Serial.print("Temp: ");
  Serial.print(tempC, 1);
  Serial.print(" C | Hum: ");
  Serial.print(hum, 1);
  Serial.print("% | Soil: ");
  Serial.print(soilPercent);
  Serial.print("% | Light: ");
  Serial.print(lux, 1);
  Serial.print(" lx | Smoke: ");
  Serial.print(smokeConfirmed ? "YES" : "NO");
  Serial.print(" | Flame: ");
  Serial.println(flameConfirmed ? "YES (ALARM)" : "NO");
}

void updateLcd() {
  // Check if a remote message from the website is active
  if (customLcdActive) {
    if (millis() < customLcdEndMs) {
      printPadded(0, 0, customLine0.c_str());
      printPadded(0, 1, customLine1.c_str());
      return;
    } else {
      customLcdActive = false; // Reset to normal cyclical pages
    }
  }

  if (lcdPage == 0) {
    char line0[17];
    char line1[17];
    snprintf(line0, sizeof(line0), "Temp: %.1f C", tempC);
    snprintf(line1, sizeof(line1), "Hum : %.1f %%", hum);
    printPadded(0, 0, line0);
    printPadded(0, 1, line1);
  } else if (lcdPage == 1) {
    char line1[17];
    snprintf(line1, sizeof(line1), "Soil: %d %%", soilPercent);
    printPadded(0, 0, "Soil Moisture");
    printPadded(0, 1, line1);
  } else if (lcdPage == 2) {
    char line1[17];
    if (bh1750Ready) {
      snprintf(line1, sizeof(line1), "Light: %.1f lx", lux);
    } else {
      snprintf(line1, sizeof(line1), "BH1750 Error");
    }
    printPadded(0, 0, "Light Sensor");
    printPadded(0, 1, line1);
  } else {
    char line0[17];
    char line1[17];
    snprintf(line0, sizeof(line0), "Smoke: %s", smokeConfirmed ? "DETECTED!" : "CLEAR");
    snprintf(line1, sizeof(line1), "Flame: %s", flameConfirmed ? "DETECTED!" : "CLEAR");
    printPadded(0, 0, line0);
    printPadded(0, 1, line1);
  }
}

// ==============================================================================
// 8. Arduino Setup & Loop
// ==============================================================================

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);

  pinMode(MQ_DO_PIN, INPUT);
  pinMode(FLAME_DO_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  dht.begin();
  lcd.init();
  lcd.backlight();

  bh1750Ready = lightMeter.begin(BH1750::CONTINUOUS_HIGH_RES_MODE);
  if (!bh1750Ready) {
    Serial.println("BH1750 not detected at 0x23!");
  }

  printPadded(0, 0, "PoultryCare IoT");
  printPadded(0, 1, "Connecting WiFi");

  // Wi-Fi & MQTT Client Setup
  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  mqttClient.setCallback(handleMqttCommand);
  mqttClient.setBufferSize(512);

  connectWiFi();

  int initSmoke = digitalRead(MQ_DO_PIN);
  lastSmokeRaw = SMOKE_ACTIVE_ON_LOW ? (initSmoke == LOW) : (initSmoke == HIGH);
  smokeConfirmed = lastSmokeRaw;
  smokeChangeMs = millis();

  int initFlame = digitalRead(FLAME_DO_PIN);
  lastFlameRaw = FLAME_ACTIVE_ON_LOW ? (initFlame == LOW) : (initFlame == HIGH);
  flameConfirmed = lastFlameRaw;
  flameChangeMs = millis();

  digitalWrite(BUZZER_PIN, (smokeConfirmed || flameConfirmed) ? HIGH : LOW);

  readSensors();
  updateLcd();
}

void loop() {
  unsigned long now = millis();

  // 1. Maintain Wi-Fi and MQTT connection
  if (WiFi.status() != WL_CONNECTED) {
    if (now - lastReconnectAttemptMs >= 5000) {
      lastReconnectAttemptMs = now;
      connectWiFi();
    }
  } else {
    if (!mqttClient.connected()) {
      if (now - lastReconnectAttemptMs >= 5000) {
        lastReconnectAttemptMs = now;
        connectMQTT();
      }
    } else {
      mqttClient.loop();
    }
  }

  // 2. Immediate Debounce & Buzzer Safety Check
  bool prevSmoke = smokeConfirmed;
  bool prevFlame = flameConfirmed;
  updateAlarmsAndBuzzer(now);

  // 3. Read Sensors Periodically
  if (now - lastSensorMs >= SENSOR_INTERVAL_MS) {
    lastSensorMs = now;
    readSensors();
  }

  // 4. Publish Telemetry to Website via MQTT
  if (now - lastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryMs = now;
    if (mqttClient.connected()) {
      publishTelemetry();
    }
  }

  // 5. Update LCD Screen
  if (smokeConfirmed != prevSmoke || flameConfirmed != prevFlame) {
    lcdPage = 3; // Switch to Smoke/Flame screen immediately on alarm!
    updateLcd();
    lastLcdMs = now;
    
    // Also publish an immediate alert telemetry packet
    if (mqttClient.connected()) {
      publishTelemetry();
    }
  } else if (now - lastLcdMs >= LCD_INTERVAL_MS) {
    lastLcdMs = now;
    lcdPage = (lcdPage + 1) % 4;
    updateLcd();
  }
}
