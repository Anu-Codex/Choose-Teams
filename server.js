require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static('public'));

// 1. Connect to MongoDB
mongoose.connect(process.env.MONGO_URI);

// 2. Data Models
const Prize = mongoose.model('Prize', new mongoose.Schema({
    label: String,
    isWon: { type: Boolean, default: false }
}));

const Code = mongoose.model('Code', new mongoose.Schema({
    code: { type: String, unique: true },
    isUsed: { type: Boolean, default: false },
    prizeWon: String
}));

// 3. The Spin Logic
app.post('/api/spin', async (req, res) => {
    const { password } = req.body;

    try {
        // Find if code exists and isn't used
        const codeDoc = await Code.findOne({ code: password, isUsed: false });
        if (!codeDoc) return res.status(403).json({ error: "Invalid or already used code." });

        // Find prizes that haven't been won yet
        const availablePrizes = await Prize.find({ isWon: false });
        if (availablePrizes.length === 0) return res.status(404).json({ error: "All prizes claimed." });

        // Pick one random prize from the remaining list
        const randomIndex = Math.floor(Math.random() * availablePrizes.length);
        const selectedPrize = availablePrizes[randomIndex];

        // Mark code as used and prize as won
        codeDoc.isUsed = true;
        codeDoc.prizeWon = selectedPrize.label;
        await codeDoc.save();

        selectedPrize.isWon = true;
        await selectedPrize.save();

        // Get the full list of prizes just to tell the wheel which "slice number" this is
        const allPrizes = await Prize.find({});
        const visualIndex = allPrizes.findIndex(p => p._id.equals(selectedPrize._id));

        res.json({ 
            prizeLabel: selectedPrize.label, 
            prizeIndex: visualIndex 
        });

    } catch (err) {
        res.status(500).json({ error: "Server Error" });
    }
});

// 4. Admin Setup (Seeds 12 prizes and 12 codes)
app.post('/api/admin/setup', async (req, res) => {
    const { adminKey, prizes, codes } = req.body;
    if (adminKey !== process.env.ADMIN_KEY) return res.status(401).send("Forbidden");

    await Prize.deleteMany({});
    await Code.deleteMany({});
    
    await Prize.insertMany(prizes.map(p => ({ label: p })));
    await Code.insertMany(codes.map(c => ({ code: c })));

    res.send("Successfully loaded 12 prizes and 12 unique codes.");
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
