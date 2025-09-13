/* Frontend script with robust error handling and mock fallback.
   - Change API_URL if your backend runs on different host/port.
   - Toggle mock mode with the checkbox in the UI.
*/

const API_URL = "http://localhost:4000/api/chat";      // chat endpoint
const HEALTH_URL = "http://localhost:4000/";          // used to check server alive
const TIMEOUT_MS = 8000;                              // request timeout

const chatBox = document.getElementById("chat-box");
const inputEl = document.getElementById("user-input");
const sendBtn = document.getElementById("send-btn");
const typingEl = document.getElementById("typing");
const statusDot = document.getElementById("status-dot");
const statusText = document.getElementById("status-text");
const retryBtn = document.getElementById("retry-btn");
const mockToggle = document.getElementById("mock-toggle");
const quickActions = document.getElementById("quick-actions");

// Simple mock responses used when backend is unavailable or mock is enabled
function mockReplyFor(query){
  query = (query||"").toLowerCase();
  if (/dining|food|cafeteria|canteen/.test(query)) return "North Cafeteria (07:30-20:00), South Coffee (08:00-18:00).";
  if (/library|books|study/.test(query)) return "Main Library open 08:00–22:00 (Mon–Fri). Study rooms available by booking.";
  if (/schedule|cs101|lecture/.test(query)) return "CS101: Mon 09:00–10:30, Room Bldg A-101, Instructor: Dr. Smith.";
  if (/transcript|apply|registrar/.test(query)) return "To apply for transcripts, visit the Registrar portal and fill the transcript request form.";
  return "Sorry, I don't have that info in mock mode. Try a different question or start the backend.";
}

/* UI helpers */
function setStatus(online, txt){
  statusDot.classList.toggle("online", online);
  statusDot.classList.toggle("offline", !online);
  statusText.textContent = txt || (online ? "Online" : "Offline");
}
function addMessage(who, text, time){
  const msg = document.createElement("div");
  msg.className = `msg ${who}`;
  const avatar = document.createElement("div"); avatar.className="avatar";
  avatar.innerText = who === "user" ? "🙂" : "🤖";
  const bubble = document.createElement("div"); bubble.className="bubble";
  bubble.innerHTML = `${escapeHtml(text)}<div class="meta">${time || (new Date()).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</div>`;
  msg.appendChild(avatar);
  msg.appendChild(bubble);
  chatBox.appendChild(msg);
  chatBox.scrollTop = chatBox.scrollHeight;
}
function escapeHtml(s){ return String(s).replace(/[&<>"]/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c])); }

/* server health check */
let healthTimer = null;
async function checkHealth(){
  try {
    const controller = new AbortController();
    const id = setTimeout(()=>controller.abort(), 2000);
    const r = await fetch(HEALTH_URL, { signal: controller.signal });
    clearTimeout(id);
    if (r.ok) {
      setStatus(true, "Backend available");
      return true;
    }
  } catch(e){}
  setStatus(false, "Backend offline");
  return false;
}
async function startHealthPoll(){
  await checkHealth();
  if (healthTimer) clearInterval(healthTimer);
  healthTimer = setInterval(checkHealth, 10000);
}

/* send message to backend with timeout and error handling */
async function sendToBackend(message){
  const controller = new AbortController();
  const id = setTimeout(()=>controller.abort(), TIMEOUT_MS);
  try {
    const resp = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: 1, message }),
      signal: controller.signal
    });
    clearTimeout(id);
    if (!resp.ok) {
      // try to read error body
      let errText = `Server returned ${resp.status}`;
      try { const j = await resp.json(); if (j.error) errText = j.error; } catch(e){}
      throw new Error(errText);
    }
    const data = await resp.json();
    return data.reply ?? "No reply from server.";
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
}

/* main send flow */
async function handleSend(text){
  if (!text) return;
  addMessage("user", text);
  inputEl.value = "";
  typingEl.classList.remove("hidden");

  const useMock = mockToggle.checked;
  try {
    if (useMock) {
      // mock mode: quick local reply
      await sleep(400 + Math.random()*400);
      const reply = mockReplyFor(text);
      typingEl.classList.add("hidden");
      addMessage("bot", reply);
      return;
    }

    // attempt normal backend call
    const online = await checkHealth();
    if (!online) {
      // fallback to mock automatically if backend down
      typingEl.classList.add("hidden");
      addMessage("bot", "⚠️ Backend offline. Toggle Mock mode or start backend.");
      return;
    }

    const reply = await sendToBackend(text);
    typingEl.classList.add("hidden");
    addMessage("bot", reply);
  } catch (err) {
    typingEl.classList.add("hidden");
    console.error("Chat error:", err);
    // display helpful error + fallback suggestion
    addMessage("bot", `⚠️ Server error: ${err.message || err}. Try enabling Mock mode.`);
  }
}

/* quick action handlers */
document.querySelectorAll(".quick-btn").forEach(btn=>{
  btn.addEventListener("click", ()=> {
    const q = btn.dataset.q;
    inputEl.value = q;
    handleSend(q);
  });
});

/* UI event handlers */
sendBtn.addEventListener("click", ()=> handleSend(inputEl.value.trim()));
document.getElementById("input-form").addEventListener("submit", (e)=>{
  e.preventDefault();
  handleSend(inputEl.value.trim());
});
retryBtn.addEventListener("click", ()=> checkHealth().then(x => { if(x) startHealthPoll(); }));

/* small utility */
function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }

/* initial welcome messages */
addMessage("bot", "Hello! I can help with schedules, dining, library hours, and admin procedures. Use quick action buttons or type your question.");
startHealthPoll();
