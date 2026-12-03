const express = require('express');
const http = require('http');
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Active Tasks Store
const activeTasks = new Map();

// Delay Helper
const sleep = (sec) => new Promise((resolve) => setTimeout(resolve, sec * 1000));

// Cookie Parser Helper
function parseCookies(cookieStr) {
    return cookieStr.split(';').map(pair => {
        const [name, ...rest] = pair.trim().split('=');
        if (!name || rest.length === 0) return null;
        return {
            name: name.trim(),
            value: rest.join('=').trim(),
            domain: '.messenger.com',
            path: '/',
            httpOnly: false,
            secure: true,
            sameSite: 'Lax'
        };
    }).filter(Boolean);
}

// ---------------- DASHBOARD UI ----------------
app.get('/', (req, res) => {
    res.send(`
<!DOCTYPE html>
<html lang="hi">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>XWD END TO END - Bot Dashboard</title>
    <!-- Stylish Google Fonts -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;800&family=Rajdhani:wght@500;700&display=swap" rel="stylesheet">
    
    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        
        body {
            font-family: 'Outfit', sans-serif;
            /* Background Photo with very light dark overlay for visibility */
            background-image: 
                linear-gradient(135deg, rgba(5, 5, 10, 0.45), rgba(15, 5, 25, 0.55)),
                url('https://i.ibb.co/KjtjBDRP/file-00000000f49c821197fdc7fcda40847d.png');
            background-size: cover;
            background-position: center;
            background-attachment: fixed;
            background-repeat: no-repeat;
            color: #f8fafc;
            padding: 60px 15px 30px; 
            min-height: 100vh;
            display: flex;
            justify-content: center;
            position: relative;
        }

        /* --- FLOATING PROFILE IMAGE (Side me gol photo) --- */
        .floating-profile {
            position: fixed;
            left: 20px;
            top: 50%;
            transform: translateY(-50%);
            width: 75px;
            height: 75px;
            border-radius: 50%;
            border: 3px solid #00f2fe;
            box-shadow: 0 0 15px #00f2fe, 0 0 30px #f093fb;
            object-fit: cover;
            animation: floatProfile 3s ease-in-out infinite;
            z-index: 999;
            background: #000;
        }

        @keyframes floatProfile {
            0%, 100% { transform: translateY(-50%) translateX(0); box-shadow: 0 0 15px #00f2fe, 0 0 30px #f093fb; }
            50% { transform: translateY(-40%) translateX(10px); box-shadow: 0 0 25px #f093fb, 0 0 50px #00f2fe; }
        }

        /* Responsive adjustment for mobile */
        @media (max-width: 768px) {
            .floating-profile {
                left: 10px;
                width: 50px;
                height: 50px;
            }
        }

        .container {
            width: 100%;
            max-width: 750px;
            /* Premium Glassmorphism */
            background: rgba(15, 15, 25, 0.65);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            padding: 35px 30px;
            border-radius: 24px;
            border: 1px solid rgba(168, 85, 247, 0.4);
            box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.7), 0 0 40px rgba(168, 85, 247, 0.2);
            position: relative;
        }

        /* TOP HEADER - XWD END TO END */
        .header-container {
            text-align: center;
            margin-bottom: 30px;
            position: relative;
            overflow: hidden; /* For the running girl */
            padding-top: 15px;
        }

        /* --- RUNNING GIRL STICKER --- */
        .running-girl {
            font-size: 45px;
            position: absolute;
            top: -10px;
            left: -10%;
            animation: runAcross 6s linear infinite;
            filter: drop-shadow(0 0 10px #f093fb);
        }

        @keyframes runAcross {
            0% { left: -10%; transform: scaleX(1); }
            45% { left: 100%; transform: scaleX(1); }
            50% { left: 100%; transform: scaleX(-1); }
            95% { left: -10%; transform: scaleX(-1); }
            100% { left: -10%; transform: scaleX(1); }
        }

        /* --- MOVING TEXT STYLES --- */
        .main-title {
            font-family: 'Rajdhani', sans-serif;
            font-size: 38px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 3px;
            background: linear-gradient(90deg, #00f2fe, #4facfe, #f093fb, #f5576c);
            background-size: 300% auto;
            -webkit-background-clip: text;
            background-clip: text;
            -webkit-text-fill-color: transparent;
            animation: shine 3s linear infinite, textWave 4s ease-in-out infinite alternate;
            text-shadow: 0 0 30px rgba(245, 87, 108, 0.3);
            margin-bottom: 5px;
            margin-top: 25px; /* Space for running girl */
        }
        
        .sub-title {
            font-size: 14px;
            color: #a78bfa;
            letter-spacing: 2px;
            text-transform: uppercase;
            font-weight: 600;
            animation: textWave 3s ease-in-out infinite alternate-reverse;
        }

        @keyframes shine { to { background-position: 300% center; } }
        @keyframes textWave { 
            0% { transform: translateY(0); }
            100% { transform: translateY(-3px); }
        }

        /* --- MOVING LABELS & EMOJIS --- */
        label {
            font-weight: 600;
            margin-top: 20px;
            display: flex;
            align-items: center;
            gap: 8px;
            color: #e2e8f0;
            font-size: 13px;
            text-transform: uppercase;
            letter-spacing: 1.5px;
            text-shadow: 0 2px 4px rgba(0,0,0,0.5);
            transition: all 0.3s ease;
        }

        label:hover {
            color: #00f2fe;
            text-shadow: 0 0 10px rgba(0, 242, 254, 0.5);
            transform: translateX(5px); /* Text move on hover */
        }

        .emoji {
            font-size: 18px;
            display: inline-block;
            animation: bounceEmoji 1.5s ease-in-out infinite alternate;
        }

        @keyframes bounceEmoji {
            0% { transform: translateY(0) rotate(0deg) scale(1); }
            100% { transform: translateY(-4px) rotate(10deg) scale(1.1); }
        }

        /* Inputs */
        input, textarea {
            width: 100%;
            padding: 14px 16px;
            margin-top: 8px;
            border-radius: 12px;
            border: 1px solid rgba(139, 92, 246, 0.3);
            background: rgba(10, 10, 15, 0.7);
            color: #fff;
            font-family: 'Outfit', sans-serif;
            font-size: 15px;
            transition: all 0.3s ease;
            box-shadow: inset 0 2px 4px rgba(0,0,0,0.3);
        }

        input:focus, textarea:focus {
            outline: none;
            border-color: #00f2fe;
            box-shadow: 0 0 15px rgba(0, 242, 254, 0.3), inset 0 2px 4px rgba(0,0,0,0.5);
            background: rgba(15, 15, 25, 0.9);
        }

        textarea { height: 95px; resize: vertical; }
        
        input[type="file"] { 
            padding: 10px; 
            cursor: pointer; 
            background: rgba(20, 20, 30, 0.8);
        }
        
        input[type="file"]::file-selector-button {
            background: linear-gradient(90deg, #00f2fe, #4facfe);
            color: #000;
            border: none;
            padding: 8px 16px;
            border-radius: 8px;
            cursor: pointer;
            font-weight: 800;
            margin-right: 15px;
            transition: transform 0.2s;
        }

        input[type="file"]::file-selector-button:hover {
            transform: scale(1.05);
        }

        /* Start Button */
        .btn-start {
            background: linear-gradient(90deg, #00f2fe, #4facfe, #f093fb);
            background-size: 200% auto;
            color: #0f0f12;
            width: 100%;
            margin-top: 25px;
            padding: 16px;
            border: none;
            border-radius: 12px;
            font-weight: 800;
            font-family: 'Rajdhani', sans-serif;
            cursor: pointer;
            font-size: 18px;
            letter-spacing: 2px;
            transition: all 0.3s ease;
            box-shadow: 0 5px 25px rgba(0, 242, 254, 0.4);
            animation: buttonPulse 2s infinite alternate;
        }

        @keyframes buttonPulse {
            0% { box-shadow: 0 5px 25px rgba(0, 242, 254, 0.4); }
            100% { box-shadow: 0 5px 35px rgba(240, 147, 251, 0.8); }
        }

        .btn-start:hover {
            transform: translateY(-3px) scale(1.02);
            background-position: right center;
        }

        /* Stop Box */
        .stop-box {
            margin-top: 25px;
            padding-top: 20px;
            border-top: 1px solid rgba(255, 255, 255, 0.1);
            display: flex;
            gap: 12px;
        }

        .stop-box input {
            margin-top: 0;
            flex: 1;
            border-color: rgba(239, 68, 68, 0.4);
        }

        .btn-stop {
            background: linear-gradient(90deg, #ef4444, #f97316);
            color: white;
            padding: 12px 24px;
            border: none;
            border-radius: 12px;
            font-weight: 800;
            font-family: 'Rajdhani', sans-serif;
            font-size: 16px;
            cursor: pointer;
            transition: all 0.3s;
            box-shadow: 0 4px 15px rgba(239, 68, 68, 0.4);
        }

        .btn-stop:hover { 
            transform: translateY(-3px); 
            box-shadow: 0 6px 25px rgba(239, 68, 68, 0.6); 
        }

        /* Stats Panel */
        .stats-panel {
            display: none;
            margin-top: 25px;
            padding: 20px;
            background: rgba(15, 15, 25, 0.8);
            border: 1px solid rgba(0, 242, 254, 0.3);
            border-radius: 16px;
            grid-template-columns: 1fr 1fr;
            gap: 15px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.5);
        }

        .stats-panel.active { 
            display: grid; 
            animation: slideUp 0.5s cubic-bezier(0.16, 1, 0.3, 1); 
        }

        @keyframes slideUp { 
            from { opacity: 0; transform: translateY(20px); } 
            to { opacity: 1; transform: translateY(0); } 
        }

        .stat-card {
            background: rgba(255, 255, 255, 0.03);
            border: 1px solid rgba(255, 255, 255, 0.08);
            padding: 15px;
            border-radius: 12px;
            position: relative;
            overflow: hidden;
            transition: all 0.3s;
        }

        .stat-card:hover { 
            transform: translateY(-3px);
            background: rgba(255, 255, 255, 0.06);
            border-color: rgba(168, 85, 247, 0.5);
        }

        .stat-card::before {
            content: '';
            position: absolute;
            top: 0; left: 0; right: 0;
            height: 2px;
            background: linear-gradient(90deg, #00f2fe, #f093fb);
        }

        .stat-label {
            font-size: 11px;
            color: #94a3b8;
            text-transform: uppercase;
            letter-spacing: 1px;
            margin-bottom: 8px;
            font-weight: 600;
        }

        .stat-value {
            font-family: 'Rajdhani', sans-serif;
            font-size: 20px;
            font-weight: 700;
            color: #00f2fe;
            word-break: break-all;
            line-height: 1.2;
            text-shadow: 0 0 10px rgba(0, 242, 254, 0.4);
        }

        .stat-value.small { font-size: 15px; }
        .stat-value.green { color: #4ade80; text-shadow: 0 0 10px rgba(74, 222, 128, 0.4); }
        .stat-value.red { color: #f87171; text-shadow: 0 0 10px rgba(248, 113, 113, 0.4); }
        .stat-value.orange { color: #fbbf24; text-shadow: 0 0 10px rgba(251, 191, 36, 0.4); }

        /* Log Box */
        .log-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-top: 30px;
            margin-bottom: 10px;
        }

        .log-header label { margin: 0; }

        .task-badge {
            background: rgba(168, 85, 247, 0.2);
            color: #c084fc;
            padding: 5px 12px;
            border-radius: 6px;
            font-weight: 700;
            font-family: 'Rajdhani', sans-serif;
            font-size: 14px;
            border: 1px solid rgba(168, 85, 247, 0.5);
            letter-spacing: 1px;
            animation: textWave 2s infinite alternate;
        }

        #logBox {
            background: #050508;
            padding: 18px;
            height: 220px;
            overflow-y: auto;
            border-radius: 12px;
            font-family: 'Consolas', 'Courier New', monospace;
            font-size: 13px;
            line-height: 1.6;
            border: 1px solid rgba(0, 242, 254, 0.2);
            color: #38bdf8;
            box-shadow: inset 0 0 30px rgba(0, 242, 254, 0.05);
        }

        #logBox::-webkit-scrollbar { width: 6px; }
        #logBox::-webkit-scrollbar-thumb { background: #a855f7; border-radius: 4px; }
        #logBox::-webkit-scrollbar-track { background: transparent; }

        .footer {
            text-align: center;
            margin-top: 25px;
            font-size: 12px;
            color: #64748b;
            letter-spacing: 1.5px;
            font-weight: 600;
            animation: textWave 4s infinite alternate;
        }
    </style>
</head>
<body>
    <!-- Floating Profile Image -->
    <img src="https://i.ibb.co/KjtjBDRP/file-00000000f49c821197fdc7fcda40847d.png" class="floating-profile" alt="Profile">

    <div class="container">
        
        <!-- HEADER -->
        <div class="header-container">
            <div class="running-girl">🏃‍♀️</div>
            <div class="main-title">XWD END TO END</div>
            <div class="sub-title">Messenger Auto Bot Dashboard</div>
        </div>

        <form id="botForm">
            <label><span class="emoji">🍪</span> Messenger Cookie String</label>
            <textarea id="cookies" placeholder="c_user=...; xs=...; datr=...;" required></textarea>

            <label><span class="emoji">🎯</span> Target UID / Group ID</label>
            <input type="text" id="threadId" placeholder="e.g. 1000XXXXXXXXX ya Group ID" required>

            <label><span class="emoji">🔐</span> E2EE 6-Digit PIN (Optional)</label>
            <input type="password" id="e2eePin" placeholder="e.g. 123456">

            <label><span class="emoji">✍️</span> Message Prefix (Optional)</label>
            <input type="text" id="prefix" placeholder="e.g. [XWD]">

            <label><span class="emoji">📄</span> Messages (.txt File Choose Karein)</label>
            <input type="file" id="msgFile" accept=".txt" required>

            <label><span class="emoji">⏱️</span> Delay (In Seconds)</label>
            <input type="number" id="delay" value="30" min="5" required>

            <button type="button" class="btn-start" onclick="startTask()">▶ START TASK</button>
        </form>

        <div class="stop-box">
            <input type="text" id="stopTaskId" placeholder="Enter Task ID to stop (TASK-123456)">
            <button type="button" class="btn-stop" onclick="stopTask()">⏹ STOP</button>
        </div>

        <!-- Live Stats Panel -->
        <div class="stats-panel" id="statsPanel">
            <div class="stat-card">
                <div class="stat-label">Task ID</div>
                <div class="stat-value small" id="sTaskId">—</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Target UID / Group</div>
                <div class="stat-value small" id="sUid">—</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">⏱ Elapsed Time</div>
                <div class="stat-value orange" id="sElapsed">00:00:00</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">📨 Messages Sent</div>
                <div class="stat-value green" id="sSent">0 / 0</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">⏳ Delay / Message</div>
                <div class="stat-value" id="sDelay">—</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">📊 Status</div>
                <div class="stat-value green" id="sStatus">—</div>
            </div>
        </div>

        <div class="log-header">
            <label><span class="emoji">📋</span> Active Task Log</label>
            <span id="currentTaskId" style="font-size:12px; color:#94a3b8;">No Task Running</span>
        </div>
        <div id="logBox">> Waiting for input...</div>

        <div class="footer">POWERED BY XWD · v2.0</div>
    </div>

    <script>
        let activeTaskId = null;
        let pollInterval = null;
        let elapsedInterval = null;
        let taskStartTime = null;
        let isStopped = false;

        function formatTime(sec) {
            const h = Math.floor(sec / 3600).toString().padStart(2, '0');
            const m = Math.floor((sec % 3600) / 60).toString().padStart(2, '0');
            const s = Math.floor(sec % 60).toString().padStart(2, '0');
            return h + ':' + m + ':' + s;
        }

        function tickElapsed() {
            if (!taskStartTime || isStopped) return;
            const sec = Math.floor((Date.now() - taskStartTime) / 1000);
            document.getElementById('sElapsed').textContent = formatTime(sec);
        }

        async function startTask() {
            const cookies = document.getElementById('cookies').value.trim();
            const threadId = document.getElementById('threadId').value.trim();
            const e2eePin = document.getElementById('e2eePin').value.trim();
            const prefix = document.getElementById('prefix').value;
            const delay = parseInt(document.getElementById('delay').value);
            const fileInput = document.getElementById('msgFile');

            if (!cookies || !threadId || fileInput.files.length === 0) {
                alert('Cookies, UID aur Message file fill karein!');
                return;
            }

            const file = fileInput.files[0];
            const text = await file.text();
            const messages = text.split('\\n').map(m => m.trim()).filter(m => m.length > 0);

            if (messages.length === 0) {
                alert('Message File khali hai!');
                return;
            }

            const response = await fetch('/api/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ cookies, threadId, e2eePin, prefix, messages, delay })
            });

            const data = await response.json();
            if (data.success) {
                activeTaskId = data.taskId;
                taskStartTime = Date.now();
                isStopped = false;

                document.getElementById('currentTaskId').innerHTML = '<span class="task-badge">' + activeTaskId + '</span>';
                document.getElementById('stopTaskId').value = activeTaskId;

                document.getElementById('sTaskId').textContent = activeTaskId;
                document.getElementById('sUid').textContent = threadId;
                document.getElementById('sSent').textContent = '0 / ' + messages.length;
                document.getElementById('sDelay').textContent = delay + 's';
                document.getElementById('sStatus').textContent = 'RUNNING';
                document.getElementById('sStatus').className = 'stat-value green';
                document.getElementById('sElapsed').textContent = '00:00:00';
                document.getElementById('statsPanel').classList.add('active');

                if(pollInterval) clearInterval(pollInterval);
                if(elapsedInterval) clearInterval(elapsedInterval);
                pollInterval = setInterval(fetchLogs, 2000);
                elapsedInterval = setInterval(tickElapsed, 1000);
            } else {
                alert("Task Start Nahi Ho Payi!");
            }
        }

        async function fetchLogs() {
            if (!activeTaskId) return;
            const res = await fetch('/api/logs/' + activeTaskId);
            const data = await res.json();
            if (data.logs) {
                const logBox = document.getElementById('logBox');
                logBox.innerHTML = data.logs.map(l => '<div>> ' + l + '</div>').join('');
                logBox.scrollTop = logBox.scrollHeight;
            }
            if (data.stats) {
                document.getElementById('sSent').textContent = data.stats.sent + ' / ' + data.stats.total;
                if (!data.stats.isRunning && !isStopped) {
                    isStopped = true;
                    document.getElementById('sStatus').textContent = 'STOPPED';
                    document.getElementById('sStatus').className = 'stat-value red';
                }
            }
        }

        async function stopTask() {
            const taskId = document.getElementById('stopTaskId').value.trim();
            if (!taskId) {
                alert('Task ID daalein!');
                return;
            }

            const response = await fetch('/api/stop', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ taskId })
            });

            const data = await response.json();
            if (taskId === activeTaskId) {
                clearInterval(pollInterval);
                clearInterval(elapsedInterval);
                isStopped = true;
                document.getElementById('sStatus').textContent = 'STOPPED';
                document.getElementById('sStatus').className = 'stat-value red';
            }
            alert(data.message);
        }
    </script>
</body>
</html>
    `);
});

// ---------------- BACKEND LOGIC ----------------

app.post('/api/start', async (req, res) => {
    const { cookies, threadId, e2eePin, prefix, messages, delay } = req.body;

    const taskId = "TASK-" + Math.floor(100000 + Math.random() * 900000);

    const taskData = {
        taskId,
        isRunning: true,
        logs: [`[${new Date().toLocaleTimeString()}] Task Initialized. ID: ${taskId}`],
        browser: null,
        context: null,
        startTime: Date.now(),
        messagesSent: 0,
        targetThreadId: threadId,
        totalMessages: messages.length
    };

    activeTasks.set(taskId, taskData);

    runPlaywrightBot(taskId, cookies, threadId, e2eePin, prefix, messages, delay);

    res.json({ success: true, taskId });
});

async function runPlaywrightBot(taskId, cookiesStr, threadId, e2eePin, prefix, messages, delay) {
    const task = activeTasks.get(taskId);
    if (!task) return;

    try {
        task.logs.push(`[${new Date().toLocaleTimeString()}] Launching Browser Engine...`);

        const browser = await chromium.launch({
            headless: true,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-accelerated-2d-canvas',
                '--no-first-run',
                '--no-zygote',
                '--disable-gpu'
            ]
        });

        task.browser = browser;

        const context = await browser.newContext({
            viewport: { width: 1280, height: 720 },
            userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
        });

        task.context = context;

        const parsedCookies = parseCookies(cookiesStr);
        await context.addCookies(parsedCookies);

        const page = await context.newPage();

        task.logs.push(`[${new Date().toLocaleTimeString()}] Navigating to Target Thread: ${threadId}`);
        await page.goto(`https://www.messenger.com/t/${threadId}`, { waitUntil: 'domcontentloaded', timeout: 60000 });

        // --- E2EE PIN AUTO-FILL CHECK ---
        if (e2eePin) {
            try {
                const pinSelector = 'input[type="password"], input[aria-label*="PIN"], input[placeholder*="PIN"]';
                const pinInput = await page.waitForSelector(pinSelector, { timeout: 8000 }).catch(() => null);

                if (pinInput) {
                    task.logs.push(`[INFO] E2EE PIN Prompt detected. Entering PIN...`);
                    await pinInput.click();
                    await pinInput.fill(e2eePin);
                    await page.keyboard.press('Enter');

                    const submitBtn = await page.$('button[type="submit"], div[role="button"]:has-text("Continue"), div[role="button"]:has-text("Submit")').catch(() => null);
                    if (submitBtn) await submitBtn.click();

                    task.logs.push(`[INFO] PIN submitted. Waiting for chat unlock...`);
                    await page.waitForTimeout(6000);

                    task.logs.push(`[DEBUG] Current URL: ${page.url()}`);
                    task.logs.push(`[DEBUG] Title: ${await page.title()}`);

                    const screenshotPath = `/tmp/${taskId}-after-pin.png`;
                    await page.screenshot({
                        path: screenshotPath,
                        fullPage: true
                    }).catch(() => {});
                    task.logs.push(`[DEBUG] Screenshot saved to ${screenshotPath}`);
                }
            } catch (pErr) {
                task.logs.push(`[DEBUG ERROR] PIN Handling Issue: ${pErr.message}`);
            }
        }

        // --- MULTI-SELECTOR CHAT INPUT CHECK ---
        const possibleSelectors = [
            'div[role="textbox"][contenteditable="true"]',
            'div[contenteditable="true"][aria-label*="Message"]',
            'div[contenteditable="true"]',
            'div[aria-label="Message"]',
            'div[role="textbox"]'
        ];

        let inputSelector = null;
        task.logs.push(`[${new Date().toLocaleTimeString()}] Searching for chat input box...`);

        for (const selector of possibleSelectors) {
            try {
                await page.waitForSelector(selector, { timeout: 6000 });
                inputSelector = selector;
                break;
            } catch (e) {
                // Try next fallback selector
            }
        }

        if (!inputSelector) {
            throw new Error(`Chat input box not found. Check screenshot at /api/screenshot/${taskId}`);
        }

        task.logs.push(`[${new Date().toLocaleTimeString()}] Connected to E2EE Chat using '${inputSelector}'. Starting loop...`);

        let index = 0;

        while (task.isRunning) {
            const rawMsg = messages[index];
            const finalPayload = (prefix ? prefix + " " : "") + rawMsg;

            try {
                await page.click(inputSelector);
                await page.keyboard.type(finalPayload, { delay: 35 });
                await page.keyboard.press('Enter');

                task.messagesSent++;
                task.logs.push(`[SUCCESS] Message #${task.messagesSent} Sent: "${finalPayload}"`);
            } catch (err) {
                task.logs.push(`[ERROR] Failed to send message: ${err.message}`);
            }

            index = (index + 1) % messages.length;

            for (let i = 0; i < delay; i++) {
                if (!task.isRunning) break;
                await sleep(1);
            }
        }

        task.logs.push(`[${new Date().toLocaleTimeString()}] Task Loop Ended.`);

    } catch (err) {
        task.logs.push(`[FATAL ERROR] ${err.message}`);
    } finally {
        if (task.browser) {
            await task.browser.close().catch(() => {});
        }
        task.isRunning = false;
    }
}

// Route to view debug screenshots directly in browser
app.get('/api/screenshot/:taskId', (req, res) => {
    const filePath = `/tmp/${req.params.taskId}-after-pin.png`;
    if (fs.existsSync(filePath)) {
        res.sendFile(filePath);
    } else {
        res.status(404).send('Screenshot not found or task has not processed PIN yet.');
    }
});

app.get('/api/logs/:taskId', (req, res) => {
    const task = activeTasks.get(req.params.taskId);
    if (!task) return res.json({ logs: ["Task not found or expired."], stats: null });
    res.json({
        logs: task.logs,
        stats: {
            sent: task.messagesSent,
            total: task.totalMessages,
            isRunning: task.isRunning,
            startTime: task.startTime,
            targetThreadId: task.targetThreadId
        }
    });
});

app.post('/api/stop', async (req, res) => {
    const { taskId } = req.body;
    const task = activeTasks.get(taskId);

    if (!task) {
        return res.json({ message: "Invalid Task ID!" });
    }

    task.isRunning = false;
    if (task.browser) {
        await task.browser.close().catch(() => {});
    }

    task.logs.push(`[${new Date().toLocaleTimeString()}] Stop signal received. Task terminated.`);
    res.json({ message: `Task ${taskId} is stopped!` });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
    console.log(`Server live on http://localhost:${PORT}`);
});
