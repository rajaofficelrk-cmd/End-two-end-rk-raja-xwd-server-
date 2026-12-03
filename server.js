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
    <title>Messenger Auto Bot Dashboard</title>
    <style>
        * { box-sizing: border-box; }
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background-image:
                linear-gradient(135deg, rgba(8, 8, 15, 0.88), rgba(20, 10, 35, 0.88)),
                url('https://i.ibb.co/KjtjBDRP/file-00000000f49c821197fdc7fcda40847d.png');
            background-size: cover;
            background-position: center;
            background-attachment: fixed;
            background-repeat: no-repeat;
            color: #e1e1e6;
            padding: 20px;
            margin: 0;
            min-height: 100vh;
        }
        .container {
            max-width: 760px;
            margin: 0 auto;
            background: rgba(15, 15, 25, 0.88);
            backdrop-filter: blur(14px);
            -webkit-backdrop-filter: blur(14px);
            padding: 28px;
            border-radius: 20px;
            border: 1px solid rgba(139, 92, 246, 0.45);
            box-shadow: 0 20px 60px rgba(139, 92, 246, 0.25), 0 0 60px rgba(236, 72, 153, 0.12);
        }
        h2 {
            text-align: center;
            background: linear-gradient(90deg, #0084ff, #a855f7, #ec4899, #f59e0b);
            background-size: 200% auto;
            -webkit-background-clip: text;
            background-clip: text;
            -webkit-text-fill-color: transparent;
            margin: 0 0 22px;
            font-size: 26px;
            font-weight: 900;
            letter-spacing: 0.5px;
            animation: shine 4s linear infinite;
        }
        @keyframes shine { to { background-position: 200% center; } }
        label {
            font-weight: 700;
            margin-top: 15px;
            display: block;
            color: #c084fc;
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 1px;
        }
        input, textarea {
            width: 100%;
            padding: 11px 14px;
            margin-top: 6px;
            border-radius: 10px;
            border: 1px solid rgba(139, 92, 246, 0.3);
            background: rgba(39, 39, 58, 0.65);
            color: #fff;
            box-sizing: border-box;
            transition: all 0.2s;
            font-family: inherit;
            font-size: 14px;
        }
        input:focus, textarea:focus {
            outline: none;
            border-color: #a855f7;
            box-shadow: 0 0 0 3px rgba(168, 85, 247, 0.18);
            background: rgba(39, 39, 58, 0.9);
        }
        textarea { height: 90px; resize: vertical; }
        input[type="file"] { padding: 8px; cursor: pointer; }
        input[type="file"]::file-selector-button {
            background: linear-gradient(90deg, #0084ff, #a855f7);
            color: #fff;
            border: none;
            padding: 6px 14px;
            border-radius: 6px;
            cursor: pointer;
            font-weight: 700;
            margin-right: 12px;
        }
        .btn-start {
            background: linear-gradient(90deg, #0084ff, #a855f7, #ec4899);
            background-size: 200% auto;
            color: white;
            width: 100%;
            margin-top: 22px;
            padding: 14px;
            border: none;
            border-radius: 10px;
            font-weight: 900;
            cursor: pointer;
            font-size: 15px;
            letter-spacing: 1.5px;
            transition: all 0.25s;
            box-shadow: 0 4px 24px rgba(168, 85, 247, 0.4);
        }
        .btn-start:hover {
            transform: translateY(-2px);
            background-position: right center;
            box-shadow: 0 8px 32px rgba(236, 72, 153, 0.5);
        }
        .btn-stop {
            background: linear-gradient(90deg, #ef4444, #f97316);
            color: white;
            padding: 11px 18px;
            border: none;
            border-radius: 10px;
            font-weight: 900;
            cursor: pointer;
            transition: all 0.2s;
            white-space: nowrap;
            letter-spacing: 0.5px;
        }
        .btn-stop:hover { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(239, 68, 68, 0.5); }
        .stop-box {
            margin-top: 25px;
            padding-top: 15px;
            border-top: 1px solid rgba(139, 92, 246, 0.25);
            display: flex;
            gap: 10px;
        }
        .stop-box input { margin-top: 0; flex: 1; }

        /* Stats Panel */
        .stats-panel {
            display: none;
            margin-top: 22px;
            padding: 16px;
            background: rgba(168, 85, 247, 0.07);
            border: 1px solid rgba(168, 85, 247, 0.35);
            border-radius: 14px;
            grid-template-columns: 1fr 1fr;
            gap: 12px;
        }
        .stats-panel.active { display: grid; animation: fadeIn 0.4s ease; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        .stat-card {
            background: linear-gradient(135deg, rgba(0, 132, 255, 0.13), rgba(168, 85, 247, 0.13));
            border: 1px solid rgba(139, 92, 246, 0.3);
            padding: 12px 14px;
            border-radius: 10px;
            position: relative;
            overflow: hidden;
            transition: transform 0.15s;
        }
        .stat-card:hover { transform: translateY(-2px); }
        .stat-card::before {
            content: '';
            position: absolute;
            top: 0; left: 0; right: 0;
            height: 3px;
            background: linear-gradient(90deg, #0084ff, #a855f7, #ec4899);
        }
        .stat-label {
            font-size: 10px;
            color: #a1a1aa;
            text-transform: uppercase;
            letter-spacing: 1.2px;
            margin-bottom: 5px;
            font-weight: 800;
        }
        .stat-value {
            font-size: 18px;
            font-weight: 900;
            background: linear-gradient(90deg, #38bdf8, #c084fc);
            -webkit-background-clip: text;
            background-clip: text;
            -webkit-text-fill-color: transparent;
            word-break: break-all;
            line-height: 1.2;
        }
        .stat-value.small { font-size: 13px; }
        .stat-value.green { background: linear-gradient(90deg, #22c55e, #4ade80); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
        .stat-value.red { background: linear-gradient(90deg, #ef4444, #f97316); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
        .stat-value.orange { background: linear-gradient(90deg, #f59e0b, #fbbf24); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }

        .live-dot {
            display: inline-block;
            width: 8px; height: 8px;
            border-radius: 50%;
            background: #22c55e;
            margin-right: 6px;
            box-shadow: 0 0 8px #22c55e;
            animation: pulse 1.2s infinite;
            vertical-align: middle;
        }
        @keyframes pulse {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.5; transform: scale(1.3); }
        }

        #logBox {
            margin-top: 18px;
            background: rgba(5, 5, 10, 0.92);
            padding: 14px;
            height: 200px;
            overflow-y: auto;
            border-radius: 10px;
            font-family: 'Consolas', 'Courier New', monospace;
            font-size: 12px;
            line-height: 1.6;
            border: 1px solid rgba(34, 197, 94, 0.3);
            color: #22c55e;
            box-shadow: inset 0 0 20px rgba(34, 197, 94, 0.05);
        }
        #logBox::-webkit-scrollbar { width: 6px; }
        #logBox::-webkit-scrollbar-thumb { background: linear-gradient(#a855f7, #ec4899); border-radius: 3px; }
        #logBox::-webkit-scrollbar-track { background: transparent; }

        .task-badge {
            background: linear-gradient(90deg, #0084ff, #a855f7);
            color: #fff;
            padding: 4px 12px;
            border-radius: 20px;
            font-weight: 900;
            font-size: 11px;
            letter-spacing: 0.5px;
            box-shadow: 0 2px 12px rgba(168, 85, 247, 0.5);
        }
        .log-label {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-top: 20px;
        }
        .log-label label { margin: 0; }
        .header-line {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 10px;
            margin-bottom: 22px;
        }
        .footer {
            text-align: center;
            margin-top: 20px;
            font-size: 11px;
            color: #52525b;
            letter-spacing: 1px;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header-line">
            <h2>🚀 Messenger Auto Bot</h2>
        </div>

        <form id="botForm">
            <label>🍪 Messenger Cookie String</label>
            <textarea id="cookies" placeholder="c_user=...; xs=...; datr=...;" required></textarea>

            <label>🎯 Target UID / Group ID</label>
            <input type="text" id="threadId" placeholder="e.g. 1000XXXXXXXXX ya Group ID" required>

            <label>🔐 E2EE 6-Digit PIN (Optional)</label>
            <input type="password" id="e2eePin" placeholder="e.g. 123456">

            <label>✍️ Message Prefix (Optional)</label>
            <input type="text" id="prefix" placeholder="e.g. [DevilX]">

            <label>📄 Messages (.txt File Choose Karein)</label>
            <input type="file" id="msgFile" accept=".txt" required>

            <label>⏱️ Delay (In Seconds)</label>
            <input type="number" id="delay" value="30" min="5" required>

            <button type="button" class="btn-start" onclick="startTask()">▶ START TASK</button>
        </form>

        <div class="stop-box">
            <input type="text" id="stopTaskId" placeholder="Enter Task ID to stop (e.g. TASK-123456)">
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

        <div class="log-label">
            <label>📋 Active Task Log</label>
            <span id="currentTaskId" style="font-size:12px;color:#a1a1aa;">No Task Running</span>
        </div>
        <div id="logBox">Waiting for input...</div>

        <div class="footer">POWERED BY PLAYWRIGHT · v2.0</div>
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
                logBox.innerHTML = data.logs.map(l => '<div>' + l + '</div>').join('');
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
