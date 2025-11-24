// =======================================================
// DEBUG MODE V3: DEEP SPAN SCANNER
// =======================================================

// 1. Create or reuse the debug overlay
let debugDiv = document.getElementById('debug-overlay');
if (!debugDiv) {
    debugDiv = document.createElement('div');
    debugDiv.id = 'debug-overlay';
    Object.assign(debugDiv.style, {
        position: 'fixed',
        top: '10px',
        right: '10px',
        width: '500px', // Made slightly wider for lists
        backgroundColor: 'rgba(0, 0, 0, 0.95)',
        color: '#0f0',
        border: '2px solid #0f0',
        zIndex: '999999',
        padding: '15px',
        fontFamily: 'monospace',
        fontSize: '11px',
        whiteSpace: 'pre-wrap',
        maxHeight: '90vh',
        overflowY: 'auto', // Scrollbar is essential here
        pointerEvents: 'none',
        boxShadow: '0 0 15px rgba(0,255,0,0.2)'
    });
    document.body.appendChild(debugDiv);
}

setInterval(scanForEditors, 1500); // Slower interval (1.5s) to handle large DOM lists

function scanForEditors() {
    let log = "--- DEEP SCAN: LISTING ALL SPANS ---\n";

    // 1. Find ALL editable areas
    const allCandidates = Array.from(document.querySelectorAll(
        'div[role="textbox"], div[role="combobox"], div[contenteditable="true"]'
    ));

    // 2. Filter: Must be VISIBLE and NOT Search/Placeholder
    const activeEditors = allCandidates.filter(el => {
        if (el.offsetParent === null) return false;
        const rect = el.getBoundingClientRect();
        if (rect.height < 5 || rect.width < 5) return false;

        const label = (el.getAttribute('aria-label') || "").toLowerCase();
        const text = el.innerText.trim();
        
        if (label.includes('search')) return false;
        if (label.includes('take a note')) return false;
        if (text === 'Take a note...') return false;
        
        return true;
    });

    if (activeEditors.length === 0) {
        debugDiv.style.borderColor = 'red';
        debugDiv.style.color = '#ffaaaa';
        debugDiv.innerText = "STATUS: No Note Editors Found.\nOpen a note to see data.";
        return;
    }

    // 3. Analyze Editors
    debugDiv.style.borderColor = '#0f0';
    debugDiv.style.color = '#ccffcc';
    
    log += `FOUND ${activeEditors.length} EDITOR(S)\n`;
    log += `========================================\n`;

    activeEditors.forEach((el, i) => {
        const label = el.getAttribute('aria-label') || '(No Label)';
        
        log += `EDITOR [${i+1}]: ${label}\n`;
        log += `----------------------------------------\n`;

        // --- DEEP SCAN LOGIC ---
        // Find every single span inside this specific editor
        const spans = Array.from(el.querySelectorAll('span'));

        if (spans.length === 0) {
            log += `   [!] No <span> tags found.\n`;
            log += `   Raw Text: "${el.innerText.substring(0, 50)}..."\n`;
        } else {
            log += `   Found ${spans.length} span elements:\n`;
            
            spans.forEach((span, sIdx) => {
                // Clean up the text for display (replace newlines with symbol)
                let spanText = span.innerText;
                let displayValidity = "✅";

                // Check if span is purely visual/empty
                if (!spanText || spanText.trim() === '') {
                    spanText = "(Empty/Whitespace)";
                    displayValidity = "⚪";
                } else {
                    spanText = spanText.replace(/\n/g, '↵');
                }

                // Log the index and the content
                // We slice long strings to keep the box readable
                const shortText = spanText.length > 60 
                    ? spanText.substring(0, 60) + "..." 
                    : spanText;

                log += `   ${sIdx.toString().padStart(3, '0')} ${displayValidity} "${shortText}"\n`;
            });
        }
        log += `\n`;
    });

    debugDiv.innerText = log;
}