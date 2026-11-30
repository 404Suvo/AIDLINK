#ifndef POULTRYCARE_MQTT_MANAGER_H
#define POULTRYCARE_MQTT_MANAGER_H

#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include "config.h"

// Command handler callback function signature
typedef std::function<void(const String& cmdId, const String& cmdType, JsonObject& payload)> CommandHandler;

class MQTTManager {
private:
    WiFiClient espClient;
    PubSubClient mqttClient;
    unsigned long lastReconnectAttempt;
    CommandHandler commandCallback;

public:
    MQTTManager() :
        mqttClient(espClient),
        lastReconnectAttempt(0),
        commandCallback(nullptr) {}

    void begin(CommandHandler cb = nullptr) {
        commandCallback = cb;
        mqttClient.setServer(MQTT_SERVER, MQTT_PORT);
        mqttClient.setBufferSize(MQTT_BUFFER_SIZE);
        mqttClient.setKeepAlive(MQTT_KEEP_ALIVE_SEC);

        // Bind incoming message callback
        mqttClient.setCallback([this](char* topic, byte* payload, unsigned int length) {
            this->handleIncomingMessage(topic, payload, length);
        });

        Serial.printf("[MQTT] Configured client for broker %s:%d\n", MQTT_SERVER, MQTT_PORT);
    }

    void setCommandHandler(CommandHandler cb) {
        commandCallback = cb;
    }

    bool isConnected() {
        return mqttClient.connected();
    }

    void connect() {
        if (mqttClient.connected()) return;

        Serial.print(F("[MQTT] Attempting connection to broker at "));
        Serial.print(MQTT_SERVER);
        Serial.print(F(":") );
        Serial.print(MQTT_PORT);
        Serial.print(F(" as client '"));
        Serial.print(DEVICE_ID);
        Serial.println(F("'..."));

        // Last Will and Testament (LWT) payload
        const char* lwtPayload = "{\"status\":\"OFFLINE\",\"device_id\":\"" DEVICE_ID "\",\"reason\":\"LWT_DISCONNECT\"}";

        bool connected = false;
        if (strlen(MQTT_USER) > 0) {
            connected = mqttClient.connect(
                DEVICE_ID,
                MQTT_USER,
                MQTT_PASSWORD,
                TOPIC_AVAILABILITY,
                1,      // QoS 1
                true,   // Retain
                lwtPayload
            );
        } else {
            connected = mqttClient.connect(
                DEVICE_ID,
                TOPIC_AVAILABILITY,
                1,
                true,
                lwtPayload
            );
        }

        if (connected) {
            Serial.println(F("[MQTT] Successfully connected to Mosquitto broker!"));

            // 1. Publish retained ONLINE availability message
            const char* onlinePayload = "{\"status\":\"ONLINE\",\"device_id\":\"" DEVICE_ID "\"}";
            mqttClient.publish(TOPIC_AVAILABILITY, onlinePayload, true);

            // 2. Subscribe to remote command topic
            mqttClient.subscribe(TOPIC_COMMANDS, 1);
            Serial.printf("[MQTT] Subscribed to command topic: %s\n", TOPIC_COMMANDS);
        } else {
            Serial.printf("[MQTT] Connection failed, rc=%d. Will retry in background.\n", mqttClient.state());
        }
    }

    void loop() {
        if (!mqttClient.connected()) {
            unsigned long now = millis();
            if (now - lastReconnectAttempt >= 5000) {
                lastReconnectAttempt = now;
                connect();
            }
        } else {
            mqttClient.loop();
        }
    }

    bool publishTelemetry(const String& jsonPayload) {
        if (!mqttClient.connected()) return false;
        return mqttClient.publish(TOPIC_TELEMETRY, jsonPayload.c_str(), false);
    }

    bool publishCommandAck(const String& commandId, const String& status, const String& message = "") {
        if (!mqttClient.connected()) return false;

        StaticJsonDocument<256> doc;
        doc["command_id"] = commandId;
        doc["device_id"] = DEVICE_ID;
        doc["status"] = status; // "EXECUTED", "REJECTED", "ERROR"
        if (message.length() > 0) {
            doc["message"] = message;
        }

        String ackJson;
        serializeJson(doc, ackJson);
        return mqttClient.publish(TOPIC_COMMAND_ACK, ackJson.c_str(), 1);
    }

private:
    void handleIncomingMessage(char* topic, byte* payload, unsigned int length) {
        char msgBuffer[length + 1];
        memcpy(msgBuffer, payload, length);
        msgBuffer[length] = '\0';

        Serial.printf("[MQTT] Received message on %s: %s\n", topic, msgBuffer);

        StaticJsonDocument<512> doc;
        DeserializationError err = deserializeJson(doc, msgBuffer);
        if (err) {
            Serial.printf("[MQTT] Failed to parse command JSON: %s\n", err.c_str());
            return;
        }

        String cmdId = doc["command_id"] | "";
        String cmdType = doc["command_type"] | "";
        JsonObject payloadObj = doc["payload"].as<JsonObject>();

        if (commandCallback && cmdType.length() > 0) {
            commandCallback(cmdId, cmdType, payloadObj);
        }
    }
};

#endif // POULTRYCARE_MQTT_MANAGER_H
