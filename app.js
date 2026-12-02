const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');       // NAYA: Password Hashing
const jwt = require('jsonwebtoken');      // NAYA: API Security
require('dotenv').config();

const Location = require('./models/Location');
const User = require('./models/User');

const app = express();
const PORT = process.env.PORT || 10000;
const JWT_SECRET = process.env.JWT_SECRET || "securetrace_super_secret_master_key_999";

app.use(cors());
app.use(express.json({ limit: '50mb' })); // Limit badha di taaki 30s Audio aaram se aa jaye

const mongoURI = process.env.MONGO_URI || "mongodb+srv://priyanshurajthakur5634_db_user:6SO3JcNKgDLWjwhm@cluster0.yb3flx7.mongodb.net/SecureTraceDB?retryWrites=true&w=majority"; 
mongoose.connect(mongoURI).then(() => console.log("[+] DATABASE CONNECTED!")).catch(err => console.log("[-] DATABASE FAILED:", err));

// --- 1. SECURE REGISTER (BCRYPT) ---
app.post('/api/register', async (req, res) => {
    try {
        const { username, password, deviceId } = req.body;
        const existingUser = await User.findOne({ username });
        if (existingUser) return res.status(400).json({ success: false, message: "Username already exists!" });
        
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const newUser = new User({ username, password: hashedPassword, deviceId });
        await newUser.save();
        res.json({ success: true, message: "Account created securely!" });
    } catch (error) { res.status(500).json({ success: false, message: "Error" }); }
});

// --- 2. SECURE LOGIN (JWT) ---
app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await User.findOne({ username });
        if (!user) return res.status(401).json({ success: false, message: "Invalid Credentials!" });

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(401).json({ success: false, message: "Invalid Credentials!" });

        const token = jwt.sign({ deviceId: user.deviceId }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ success: true, deviceId: user.deviceId, token: token });
    } catch (error) { res.status(500).json({ success: false, message: "Error" }); }
});

// --- 3. TARGET DEVICE SYNC ---
app.post('/api/update-location', async (req, res) => {
    try {
        const { deviceId, lat, lng, accuracy, battery, network, ipAddress } = req.body;
        const newLocation = new Location({ deviceId, latitude: lat, longitude: lng, accuracy, battery, network, ipAddress });
        await newLocation.save();
        res.json({ success: true });
    } catch (error) { res.status(500).json({ success: false }); }
});

// --- JWT MIDDLEWARE FOR DASHBOARD ---
const verifyToken = (req, res, next) => {
    const token = req.headers['authorization'];
    if (!token) return res.status(403).json({ status: "UNAUTHORIZED: NO TOKEN" });
    try {
        const decoded = jwt.verify(token.split(" ")[1], JWT_SECRET);
        req.deviceId = decoded.deviceId;
        next();
    } catch (err) { return res.status(401).json({ status: "UNAUTHORIZED: INVALID TOKEN" }); }
};

// --- 4. SECURED DASHBOARD DATA ---
app.post('/api/get-location', verifyToken, async (req, res) => {
    try {
        const deviceId = req.deviceId;
        const locations = await Location.find({ deviceId }).sort({ timestamp: -1 }).limit(50);
        
        // Latest Media dhoondh rahe hain taaki naye GPS se media gayab na ho
        const latestPhotoDoc = await Location.findOne({ deviceId, photoUrl: { $ne: null, $ne: "" } }).sort({ timestamp: -1 });
        const latestAudioDoc = await Location.findOne({ deviceId, audioUrl: { $ne: null, $ne: "" } }).sort({ timestamp: -1 });

        if (locations.length > 0) {
            const latest = locations[0];
            const routeHistory = locations.map(loc => [parseFloat(loc.latitude), parseFloat(loc.longitude)]);
            
            res.json({
                lat: parseFloat(latest.latitude), lng: parseFloat(latest.longitude),
                accuracy: parseFloat(latest.accuracy), battery: latest.battery || "Unknown",
                network: latest.network || "Unknown", ipAddress: latest.ipAddress || "Detecting...",
                photoUrl: latestPhotoDoc ? latestPhotoDoc.photoUrl : "",
                audioUrl: latestAudioDoc ? latestAudioDoc.audioUrl : "", 
                status: "LIVE TRACKING ACTIVE",
                history: routeHistory 
            });
        } else { res.json({ status: "TARGET OFFLINE" }); }
    } catch (error) { res.status(500).json({ status: "ERROR" }); }
});

// --- COMMAND SYSTEMS (SECURED) ---
app.post('/api/send-command', verifyToken, async (req, res) => {
    try {
        await User.findOneAndUpdate({ deviceId: req.deviceId }, { actionCommand: req.body.command });
        res.json({ success: true });
    } catch (err) { res.status(500).json({ success: false }); }
});

app.post('/api/check-command', async (req, res) => {
    try {
        const user = await User.findOne({ deviceId: req.body.deviceId });
        res.json({ command: user ? user.actionCommand : "NONE" });
    } catch (err) { res.status(500).json({ command: "NONE" }); }
});

app.post('/api/upload-photo', async (req, res) => {
    try {
        const { deviceId, photoUrl } = req.body;
        const latest = await Location.findOne({ deviceId }).sort({ timestamp: -1 });
        if (latest) { latest.photoUrl = photoUrl; await latest.save(); }
        await User.findOneAndUpdate({ deviceId }, { actionCommand: "NONE" });
        res.json({ success: true });
    } catch (err) { res.status(500).json({ success: false }); }
});

app.post('/api/upload-audio', async (req, res) => {
    try {
        const { deviceId, audioUrl } = req.body;
        const latest = await Location.findOne({ deviceId }).sort({ timestamp: -1 });
        if (latest) { latest.audioUrl = audioUrl; await latest.save(); }
        await User.findOneAndUpdate({ deviceId }, { actionCommand: "NONE" });
        res.json({ success: true });
    } catch (err) { res.status(500).json({ success: false }); }
});

// --- SMART FOLDER FINDER (Fix for Render) ---
let folderPath = path.join(__dirname, 'public');
if (!fs.existsSync(folderPath)) {
    if (fs.existsSync(path.join(__dirname, 'frontend'))) folderPath = path.join(__dirname, 'frontend');
    else folderPath = __dirname; 
}
app.use(express.static(folderPath));

// --- CRASH-PROOF CATCH ALL ROUTE ---
app.use((req, res) => {
    const pNames = ['index.html', 'Index.html', 'index.htm'];
    let found = null;
    for (let name of pNames) {
        let ep = path.join(folderPath, name);
        if (fs.existsSync(ep)) { found = ep; break; }
    }
    if (found) res.sendFile(found);
    else res.send("<h2>File Not Found</h2>");
});

app.listen(PORT, () => console.log(`[+] SYSTEM ONLINE ON PORT ${PORT}`));
