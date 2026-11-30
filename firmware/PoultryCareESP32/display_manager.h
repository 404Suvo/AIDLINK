#ifndef POULTRYCARE_DISPLAY_MANAGER_H
#define POULTRYCARE_DISPLAY_MANAGER_H

#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include "config.h"

class DisplayManager {
private:
    LiquidCrystal_I2C* lcd;
    bool lcdDetected;
    uint8_t i2cAddress;
    unsigned long lastPageSwitch;
    int currentPage;
    unsigned long customMessageExpiry;
    String customLine1;
    String customLine2;

public:
    DisplayManager() :
        lcd(nullptr),
        lcdDetected(false),
        i2cAddress(LCD_I2C_ADDR),
        lastPageSwitch(0),
        currentPage(0),
        customMessageExpiry(0) {}

    ~DisplayManager() {
        if (lcd) delete lcd;
    }

    bool begin() {
        // Scan I2C bus for LCD backpack
        i2cAddress = scanI2CForLCD();
        if (i2cAddress == 0) {
            Serial.println(F("[LCD] No I2C LCD backpack detected. Running in headless display mode."));
            lcdDetected = false;
            return false;
        }

        Serial.printf("[LCD] Detected PCF8574 I2C LCD at address 0x%02X\n", i2cAddress);
        lcd = new LiquidCrystal_I2C(i2cAddress, LCD_COLS, LCD_ROWS);
        lcd->init();
        lcd->backlight();
        lcd->clear();
        lcd->setCursor(0, 0);
        lcd->print("PoultryCare IoT");
        lcd->setCursor(0, 1);
        lcd->print(DEVICE_ID);
        lcdDetected = true;
        return true;
    }

    uint8_t scanI2CForLCD() {
        uint8_t possibleAddrs[] = {0x27, 0x3F, 0x26, 0x3E, 0x20};
        for (uint8_t addr : possibleAddrs) {
            Wire.beginTransmission(addr);
            if (Wire.endTransmission() == 0) {
                return addr;
            }
        }
        return 0;
    }

    bool isAvailable() const {
        return lcdDetected;
    }

    void showCustomMessage(const String& l1, const String& l2, unsigned long durationMs = 10000) {
        if (!lcdDetected || !lcd) return;
        customLine1 = l1.substring(0, 16);
        customLine2 = l2.substring(0, 16);
        customMessageExpiry = millis() + durationMs;

        lcd->clear();
        lcd->setCursor(0, 0);
        lcd->print(customLine1);
        lcd->setCursor(0, 1);
        lcd->print(customLine2);
    }

    void updateScreen(
        float tempC, float humPct,
        float lightLux, float soilPct, int smokeRaw,
        bool flameDetected, bool buzzerState,
        bool wifiConnected, bool mqttConnected
    ) {
        if (!lcdDetected || !lcd) return;

        unsigned long now = millis();

        // Check if custom message is active
        if (customMessageExpiry > 0) {
            if (now < customMessageExpiry) {
                return;
            }
            customMessageExpiry = 0;
            lcd->clear();
        }

        // Cycle pages every 3 seconds
        if (now - lastPageSwitch >= 3000) {
            lastPageSwitch = now;
            currentPage = (currentPage + 1) % 3;
            lcd->clear();
        }

        char line0[17];
        char line1[17];

        if (currentPage == 0) {
            // Page 1: Temperature & Humidity
            if (!isnan(tempC)) {
                snprintf(line0, sizeof(line0), "Temp: %.1f%cC", tempC, 223);
            } else {
                snprintf(line0, sizeof(line0), "Temp: ERR");
            }

            if (!isnan(humPct)) {
                snprintf(line1, sizeof(line1), "Hum:  %.1f%% %s%s",
                    humPct,
                    wifiConnected ? "W" : "!",
                    mqttConnected ? "M" : "!");
            } else {
                snprintf(line1, sizeof(line1), "Hum:  ERR");
            }
        } else if (currentPage == 1) {
            // Page 2: Ambient Light & Soil Moisture
            snprintf(line0, sizeof(line0), "Light: %.0flux", lightLux >= 0 ? lightLux : 0.0);
            if (soilPct >= 0) {
                snprintf(line1, sizeof(line1), "Soil:  %.0f%% M:%d", soilPct, smokeRaw);
            } else {
                snprintf(line1, sizeof(line1), "Soil:  N/A M:%d", smokeRaw);
            }
        } else {
            // Page 3: Flame & Buzzer Status
            snprintf(line0, sizeof(line0), "Flame: %s", flameDetected ? "ALERT! YES" : "Normal NO");
            snprintf(line1, sizeof(line1), "Buzzer: %s", buzzerState ? "ACTIVE" : "Silent");
        }

        lcd->setCursor(0, 0);
        lcd->print(line0);
        lcd->setCursor(0, 1);
        lcd->print(line1);
    }
};

#endif // POULTRYCARE_DISPLAY_MANAGER_H
