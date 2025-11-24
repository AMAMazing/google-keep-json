document.getElementById('downloadBtn').addEventListener('click', () => {
  const category = document.getElementById('category').value.trim();
  const status = document.getElementById('status');
  status.textContent = 'Initializing...';

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const activeTab = tabs[0];
    
    // Safety check for URL
    if (!activeTab || !activeTab.url.includes('keep.google.com')) {
      status.textContent = 'Error: Please navigate to Google Keep.';
      return;
    }

    status.textContent = 'Scraping notes...';

    // Send message to content script
    chrome.tabs.sendMessage(activeTab.id, { action: 'scrape', category: category }, (response) => {
      // Check for connection errors (e.g., content script not loaded)
      if (chrome.runtime.lastError) {
        status.textContent = 'Error: Please refresh the Google Keep page and try again.';
        console.error(chrome.runtime.lastError);
        return;
      }

      if (response && response.success) {
        status.textContent = `Found ${response.count} notes. Downloading...`;
        
        // Create a blob and download
        const blob = new Blob([JSON.stringify(response.data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        
        chrome.downloads.download({
          url: url,
          filename: `${category ? category : 'google-keep-notes'}.json`,
          saveAs: true
        }, (downloadId) => {
          if (chrome.runtime.lastError) {
            status.textContent = 'Download failed: ' + chrome.runtime.lastError.message;
          } else {
            status.textContent = 'Download Complete!';
          }
        });
      } else {
        status.textContent = response.error || 'No notes found for this category.';
      }
    });
  });
});
