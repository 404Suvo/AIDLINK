#ifndef POULTRYCARE_BUZZER_MANAGER_H
#define POULTRYCARE_BUZZER_MANAGER_H

#include <Arduino.h>
#include "config.h"

enum BuzzerPattern {
    BUZZER_PATTERN_OFF,
    BUZZER_PATTERN_CONTINUOUS,
    BUZZER_PATTERN_ALERT_PULSE,   // Fast emergency pulses
    BUZZER_PATTERN_WARNING_BEEP,  // Intermittent beep
    BUZZER_PATTERN_SINGLE_BEEP    // One confirmation beep
};

class BuzzerManager {
private:
    bool currentState;
    BuzzerPattern activePattern;
    unsigned long patternTimestamp;
    int beepCount;
    bool localAlarmActive;

public:
    BuzzerManager() :
        currentState(false),
        activePattern(BUZZER_PATTERN_OFF),
        patternTimestamp(0),
        beepCount(0),
        localAlarmActive(false) {}

    void begin() {
        pinMode(PIN_BUZZER, OUTPUT);
        digitalWrite(PIN_BUZZER, LOW);
        currentState = false;
        Serial.printf("[BUZZER] Configured PN2222A low-side drive on GPIO%d\n", PIN_BUZZER);
    }

    void setBuzzer(bool on) {
        currentState = on;
        digitalWrite(PIN_BUZZER, on ? HIGH : LOW);
    }

    bool getState() const {
        return currentState;
    }

    void setPattern(BuzzerPattern pattern) {
        activePattern = pattern;
        patternTimestamp = millis();
        beepCount = 0;
        if (pattern == BUZZER_PATTERN_OFF) {
            setBuzzer(false);
        } else if (pattern == BUZZER_PATTERN_CONTINUOUS) {
            setBuzzer(true);
        }
    }

    void triggerLocalSafetyAlarm(bool triggered) {
        localAlarmActive = triggered;
        if (triggered && activePattern != BUZZER_PATTERN_ALERT_PULSE) {
            setPattern(BUZZER_PATTERN_ALERT_PULSE);
        } else if (!triggered && localAlarmActive) {
            localAlarmActive = false;
            setPattern(BUZZER_PATTERN_OFF);
        }
    }

    void loop() {
        if (activePattern == BUZZER_PATTERN_OFF || activePattern == BUZZER_PATTERN_CONTINUOUS) {
            return;
        }

        unsigned long now = millis();

        if (activePattern == BUZZER_PATTERN_ALERT_PULSE) {
            // 150ms ON, 150ms OFF emergency pattern
            if (now - patternTimestamp >= 150) {
                patternTimestamp = now;
                setBuzzer(!currentState);
            }
        } else if (activePattern == BUZZER_PATTERN_WARNING_BEEP) {
            // 500ms ON, 1500ms OFF warning pattern
            if (currentState && (now - patternTimestamp >= 500)) {
                setBuzzer(false);
                patternTimestamp = now;
            } else if (!currentState && (now - patternTimestamp >= 1500)) {
                setBuzzer(true);
                patternTimestamp = now;
            }
        } else if (activePattern == BUZZER_PATTERN_SINGLE_BEEP) {
            // 200ms single beep then off
            if (currentState && (now - patternTimestamp >= 200)) {
                setBuzzer(false);
                activePattern = BUZZER_PATTERN_OFF;
            } else if (!currentState && beepCount == 0) {
                setBuzzer(true);
                beepCount = 1;
                patternTimestamp = now;
            }
        }
    }
};

#endif // POULTRYCARE_BUZZER_MANAGER_H
