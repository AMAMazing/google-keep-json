// =======================================================
// GOOGLE KEEP SCRAPER: SPAN-AWARE EDITION
// =======================================================

// Global State
let isScraping = false;
let scrapedData = [];

// 1. INJECT UI STYLES
const STYLES = `
  #keep-scraper-ui {
    position: fixed; top: 20px; right: 20px; width: 450px; height: 90vh;
    background-color: #202124; border: 1px solid #5f6368;
    box-shadow: 0 8px 24px rgba(0,0,0,0.5); z-index: 99999;
    display: flex; flex-direction: column; border-radius: 8px;
    font-family: 'Google Sans', Roboto, Arial, sans-serif; color: #e8eaed;
  }
  #keep-scraper-header { padding: 15px; background: #2D2E31; border-bottom: 1px solid #5f6368; }
  .header-title { font-size: 16px; font-weight: bold; color: #fff; margin-bottom: 10px; }
  .header-controls { display: flex; gap: 8px; }
  input.ks-input { background: #3c4043; border: 1px solid #5f6368; color: #fff; padding: 6px; border-radius: 4px; flex: 1; }
  #keep-scraper-body { flex: 1; overflow-y: auto; padding: 10px; background: #202124; }
  .scraped-card { background-color: #2D2E31; border: 1px solid #5f6368; border-radius: 8px; padding: 12px; margin-bottom: 10px; cursor: pointer; }
  .scraped-card h4 { margin: 0 0 5px 0; color:#fff; }
  .scraped-card pre { white-space: pre-wrap; color: #9aa0a6; margin: 0; font-size: 11px; max-height: 60px; overflow: hidden; }
  .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; background: #5f6368; margin-right: 5px; }
  #keep-scraper-footer { padding: 15px; border-top: 1px solid #5f6368; background: #2D2E31; display: flex; gap: 10px; }
  .ks-btn { flex: 1; padding: 10px; border: none; border-radius: 4px; cursor: pointer; font-weight: bold; }
  .btn-start { background: #81c995; color: #202124; }
  .btn-stop { background: #f28b82; color: #202124; display: none; }
  .btn-dl { background: #8ab4f8; color: #202124; }
`;

const styleSheet = document.createElement("style");
styleSheet.innerText = STYLES;
document.head.appendChild(styleSheet);

// 2. CREATE UI
function initDashboard() {
    if (document.getElementById('keep-scraper-ui')) return;
    const ui = document.createElement('div');
    ui.id = 'keep-scraper-ui';
    ui.innerHTML = `
        <div id="keep-scraper-header">
            <div class="header-title">Keep Scraper (Span Wait)</div>
            <div class="header-controls">
                <input type="text" id="ks-category" class="ks-input" placeholder="Filter by Label (Optional)">
                <button id="btn-start" class="ks-btn btn-start">START SCAN</button>
                <button id="btn-stop" class="ks-btn btn-stop">STOP</button>
            </div>
            <div id="ks-status" style="margin-top:8px; font-size:11px; color:#9aa0a6;">Ready.</div>
        </div>
        <div id="keep-scraper-body"></div>
        <div id="keep-scraper-footer">
            <button id="btn-dl" class="ks-btn btn-dl" disabled>DOWNLOAD JSON</button>
        </div>
    `;
    document.body.appendChild(ui);

    document.getElementById('btn-start').onclick = startScraping;
    document.getElementById('btn-stop').onclick = stopScraping;
    document.getElementById('btn-dl').onclick = () => downloadJSON(scrapedData);
}

initDashboard();

// 3. CORE LOGIC
function updateStatus(msg) { document.getElementById('ks-status').innerText = msg; }

function stopScraping() {
    isScraping = false;
    document.getElementById('btn-start').style.display = 'block';
    document.getElementById('btn-stop').style.display = 'none';
    updateStatus("Stopped by user.");
}

async function startScraping() {
    isScraping = true;
    scrapedData = [];
    document.getElementById('keep-scraper-body').innerHTML = '';
    document.getElementById('btn-start').style.display = 'none';
    document.getElementById('btn-stop').style.display = 'block';
    
    const category = document.getElementById('ks-category').value.trim();
    
    try {
        await scrapeNotes(category);
    } catch (e) {
        console.error(e);
        updateStatus("Error: " + e.message);
    }
    
    stopScraping();
    if (scrapedData.length > 0) document.getElementById('btn-dl').disabled = false;
}

async function scrapeNotes(categoryFilter) {
    updateStatus("Scrolling to load notes...");
    await autoScroll();

    // Identify cards that are actual notes (exclude "Take a note" box)
    const allCards = Array.from(document.querySelectorAll('.IZ65Hb-TBnied'));
    const validCards = allCards.filter(c => c.innerText.length > 0 && !c.innerText.includes("Take a note…"));
    
    updateStatus(`Found ${validCards.length} potential notes.`);

    for (let i = 0; i < validCards.length; i++) {
        if (!isScraping) break;
        
        const card = validCards[i];
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.style.outline = "2px solid #8ab4f8"; // Highlight current

        let noteData = { title: "Untitled", body: "", labels: [], type: "text" };

        try {
            // 1. OPEN NOTE
            card.click();
            const modal = await waitForElement('div[role="dialog"]', 2000);

            if (modal) {
                await delay(300); // Wait for animation

                // 2. GET TITLE
                const titleEl = modal.querySelector('div[role="textbox"][aria-label="Title"]');
                if (titleEl) noteData.title = titleEl.innerText.trim() || "Untitled";

                // 3. GET BODY (THE COMPLEX PART)
                // Check for Checkbox List first
                const listItems = modal.querySelectorAll('div[role="listitem"]');
                
                if (listItems.length > 0) {
                    // IT IS A LIST
                    noteData.type = "list";
                    noteData.body = Array.from(listItems).map(item => {
                        const textEl = item.querySelector('[role="textbox"], [contenteditable="true"]');
                        const isChecked = item.getAttribute('aria-checked') === 'true';
                        const txt = textEl ? textEl.innerText.trim() : "";
                        return txt ? `${isChecked ? '[x]' : '[ ]'} ${txt}` : null;
                    }).filter(x => x).join('\n');
                } else {
                    // IT IS TEXT - APPLY SPAN WAIT LOGIC
                    // Find the editable body div (it's the one that isn't the title)
                    const editors = Array.from(modal.querySelectorAll('div[contenteditable="true"]'));
                    const bodyEditor = editors.find(el => el.getAttribute('aria-label') !== 'Title') || editors[1] || editors[0];

                    if (bodyEditor) {
                        const initialText = bodyEditor.innerText.trim();
                        
                        // CHECK: Is there text?
                        if (initialText.length === 0) {
                            noteData.body = ""; // Empty body, don't wait
                        } else {
                            // CHECK: Are there spans?
                            let spans = bodyEditor.querySelectorAll('span');
                            
                            if (spans.length === 0) {
                                updateStatus(`Note ${i+1}: Waiting for spans to load...`);
                                // WAIT LOOP
                                let attempts = 0;
                                while (attempts < 8) { // Wait up to 4 seconds
                                    await delay(500);
                                    spans = bodyEditor.querySelectorAll('span');
                                    if (spans.length > 0) break; // Spans found!
                                    attempts++;
                                }
                            }
                            // Extract now (either spans appeared or we timed out)
                            noteData.body = bodyEditor.innerText; 
                        }
                    }
                }

                // 4. GET LABELS
                const labelEls = modal.querySelectorAll('.jzP6rf');
                noteData.labels = Array.from(labelEls).map(l => l.innerText.trim());

                // 5. CLOSE MODAL
                const closeBtn = modal.querySelector('div[role="button"][aria-label="Close"]');
                if (closeBtn) closeBtn.click();
                else document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles:true, key: 'Escape', keyCode: 27 }));
                await delay(400); // Wait for close
            }
        } catch (err) {
            console.warn("Failed to scrape note", err);
            // Force close if stuck
            document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles:true, key: 'Escape', keyCode: 27 }));
        }

        card.style.outline = "none";

        // Check Filter
        let include = true;
        if (categoryFilter && !noteData.labels.some(l => l.toLowerCase().includes(categoryFilter.toLowerCase()))) {
            include = false;
        }

        if (include) {
            scrapedData.push(noteData);
            addNoteToUI(noteData, scrapedData.length);
        }
        
        updateStatus(`Processed ${i+1}/${validCards.length}`);
    }
}

// UI Helpers
function addNoteToUI(note, index) {
    const container = document.getElementById('keep-scraper-body');
    const div = document.createElement('div');
    div.className = 'scraped-card';
    div.innerHTML = `
        <h4><span class="badge">#${index}</span> ${note.title}</h4>
        <pre>${note.body.substring(0, 150)}${note.body.length > 150 ? '...' : ''}</pre>
        <div style="margin-top:5px; font-size:10px; color:#5f6368">${note.labels.join(', ')}</div>
    `;
    container.prepend(div);
}

function downloadJSON(data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], {type : 'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'keep_notes.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

// Utils
const delay = ms => new Promise(r => setTimeout(r, ms));
function waitForElement(sel, timeout) {
    return new Promise(resolve => {
        if (document.querySelector(sel)) return resolve(document.querySelector(sel));
        const obs = new MutationObserver(() => {
            if (document.querySelector(sel)) { obs.disconnect(); resolve(document.querySelector(sel)); }
        });
        obs.observe(document.body, {childList:true, subtree:true});
        setTimeout(() => { obs.disconnect(); resolve(null); }, timeout);
    });
}
async function autoScroll() {
    window.scrollTo(0, document.body.scrollHeight);
    await delay(1500);
}