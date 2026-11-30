import asyncio
import logging
from amqtt.broker import Broker

logger = logging.getLogger("mqtt_broker")
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] [LOCAL-BROKER] %(message)s")

config = {
    "listeners": {
        "default": {
            "type": "tcp",
            "bind": "0.0.0.0:1883",
            "max_connections": 100,
        }
    },
    "sys_interval": 0,
    "auth": {
        "allow-anonymous": True,
        "plugins": ["auth_anonymous"],
    },
    "topic-check": {
        "enabled": False,
    },
}

async def run_broker():
    broker = Broker(config)
    await broker.start()
    logging.info("=" * 60)
    logging.info("  PoultryCare Local MQTT Broker running on port 1883")
    logging.info("  Listening on 0.0.0.0:1883 (Local LAN + Localhost)")
    logging.info("  ESP32 can connect directly to your PC's IP on port 1883!")
    logging.info("=" * 60)
    try:
        while True:
            await asyncio.sleep(3600)
    except asyncio.CancelledError:
        await broker.shutdown()

if __name__ == "__main__":
    try:
        asyncio.run(run_broker())
    except KeyboardInterrupt:
        print("\nBroker stopped by user.")
