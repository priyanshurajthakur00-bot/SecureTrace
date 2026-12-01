import requests
import time
import random

# YAHAN APNA DEVICE ID DAALNA (Jo account banate waqt mila tha)
DEVICE_ID = "DEV-96805"
SERVER_URL = "https://securetrace-k35r.onrender.com/api/update-location"

print(f"[*] Starting Stealth Tracker for {DEVICE_ID}...")

while True:
    # Fake coordinates (Kyunki laptop mein hardware GPS nahi hota, isliye main testing ke liye fix location de raha hoon)
    payload = {
        "deviceId": DEVICE_ID,
        "lat": 26.8467 + random.uniform(-0.001, 0.001), # Thoda move karta hua dikhega
        "lng": 80.9462 + random.uniform(-0.001, 0.001),
        "accuracy": 10,
        "battery": "100%",
        "network": "WIFI-PYTHON",
        "ipAddress": "127.0.0.1"
    }
    
    try:
        response = requests.post(SERVER_URL, json=payload)
        print("[+] Tracker Data Synced to Server!")
    except Exception as e:
        print("[-] Server Offline")
        
    time.sleep(5) # Har 5 second mein data bhejega
