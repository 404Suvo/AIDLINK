#ifndef POULTRYCARE_WIFI_MANAGER_H
#define POULTRYCARE_WIFI_MANAGER_H

#include <WiFi.h>
#include <time.h>
#include "config.h"

class WiFiManager {
private:
    unsigned long lastReconnectAttempt;
    bool timeSynchronized;

public:
    WiFiManager() : lastReconnectAttempt(0), timeSynchronized(false) {}

    void begin() {
        WiFi.mode(WIFI_STA);
        WiFi.setSleep(false);
        Serial.println(F("[WIFI] Initializing 2.4 GHz Wi-Fi station mode..."));
        Serial.printf("[WIFI] Connecting to SSID: %s ...\n", WIFI_SSID);
        WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

        int attempts = 0;
        while (WiFi.status() != WL_CONNECTED && attempts < 30) {
            delay(500);
            Serial.print(F("."));
            attempts++;
        }
        Serial.println();

        if (WiFi.status() == WL_CONNECTED) {
            Serial.print(F("[WIFI] Connected successfully! IP Address: "));
            Serial.println(WiFi.localIP());
            Serial.printf("[WIFI] Signal Strength (RSSI): %d dBm\n", WiFi.RSSI());
            syncNTPTime();
        } else {
            Serial.printf("[WIFI] Initial connection attempt timed out (status code: %d).\n", WiFi.status());
            if (WiFi.status() == WL_NO_SSID_AVAIL) {
                Serial.println(F("[WIFI ERROR] SSID not found! Check hotspot/router name and ensure 2.4 GHz is active."));
            } else if (WiFi.status() == WL_CONNECT_FAILED) {
                Serial.println(F("[WIFI ERROR] Connection failed! Check password."));
            }
            lastReconnectAttempt = millis();
        }
    }

    void connect() {
        if (WiFi.status() == WL_CONNECTED) return;
        WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
        lastReconnectAttempt = millis();
    }

    void loop() {
        if (WiFi.status() != WL_CONNECTED) {
            unsigned long now = millis();
            if (now - lastReconnectAttempt >= 15000) {
                lastReconnectAttempt = now;
                Serial.printf("[WIFI] Status: %d. Reconnecting to %s in background...\n", WiFi.status(), WIFI_SSID);
                WiFi.reconnect();
            }
        } else if (!timeSynchronized) {
            syncNTPTime();
        }
    }

    bool isConnected() const {
        return WiFi.status() == WL_CONNECTED;
    }

    IPAddress getLocalIP() const {
        return WiFi.localIP();
    }

    int32_t getRSSI() const {
        return WiFi.RSSI();
    }

    void syncNTPTime() {
        Serial.println(F("[NTP] Initializing UTC time synchronization..."));
        configTime(GMT_OFFSET_SEC, DAYLIGHT_OFFSET_SEC, NTP_SERVER_1, NTP_SERVER_2);
        
        struct tm timeinfo;
        if (getLocalTime(&timeinfo, 2000)) {
            timeSynchronized = true;
            Serial.printf("[NTP] UTC Time synchronized: %04d-%02d-%02dT%02d:%02d:%02dZ\n",
                timeinfo.tm_year + 1900, timeinfo.tm_mon + 1, timeinfo.tm_mday,
                timeinfo.tm_hour, timeinfo.tm_min, timeinfo.tm_sec);
        } else {
            Serial.println(F("[NTP] Time sync pending (will retry in next cycle)"));
        }
    }

    String getISOTimestamp() const {
        struct tm timeinfo;
        if (!getLocalTime(&timeinfo, 50)) {
            return String("");
        }
        char buf[25];
        snprintf(buf, sizeof(buf), "%04d-%02d-%02dT%02d:%02d:%02dZ",
                 timeinfo.tm_year + 1900, timeinfo.tm_mon + 1, timeinfo.tm_mday,
                 timeinfo.tm_hour, timeinfo.tm_min, timeinfo.tm_sec);
        return String(buf);
    }
};

#endif // POULTRYCARE_WIFI_MANAGER_H
