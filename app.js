document.addEventListener('DOMContentLoaded', () => {
    const API_URL = 'http://localhost:8080/api/transactions';
    const logs = [];
    let stats = { scanned: 0, threats: 0, safe: 0 };

    // DOM Elements
    const navItems = document.querySelectorAll('.nav-item');
    const pages = document.querySelectorAll('.page');
    const form = document.getElementById('transaction-form');
    const btnText = document.querySelector('.btn-text');
    const loader = document.getElementById('scan-loader');
    const resultPane = document.getElementById('recent-result-pane');
    const resultContent = document.getElementById('result-content');
    const alertContainer = document.getElementById('alert-container');

    // Mobile Menu
    const mobileBtn = document.getElementById('mobile-menu-btn');
    const navLinks = document.getElementById('nav-links');
    mobileBtn.addEventListener('click', () => navLinks.classList.toggle('show'));

    // Navigation
    function navigateTo(pageId) {
        navItems.forEach(item => {
            if (item.dataset.page === pageId) item.classList.add('active');
            else item.classList.remove('active');
        });

        pages.forEach(page => {
            if (page.id === pageId) page.classList.add('active');
            else page.classList.remove('active');
        });
        
        if(window.innerWidth <= 768) {
            navLinks.classList.remove('show');
        }
    }

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            navigateTo(item.dataset.page);
        });
    });

    // Toast Alerts System
    function showAlert(type, title, message) {
        const alertHtml = `
            <div class="alert alert-${type}">
                <div class="alert-icon">${type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️'}</div>
                <div class="alert-content">
                    <div class="alert-title">${title}</div>
                    <p>${message}</p>
                </div>
            </div>
        `;
        alertContainer.insertAdjacentHTML('beforeend', alertHtml);
        const newAlert = alertContainer.lastElementChild;
        
        // Auto remove alert after 4 seconds
        setTimeout(() => {
            newAlert.style.opacity = '0';
            setTimeout(() => newAlert.remove(), 300);
        }, 4000);
    }

    // Form Submission
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const cardInput = document.getElementById('card-number').value;
        const amountInput = document.getElementById('amount').value;
        const locationInput = document.getElementById('location').value;

        // UI Loading State (Explicitly showing loading animation on submit)
        btnText.textContent = 'Scanning...';
        loader.classList.remove('hidden');
        document.getElementById('btn-submit').disabled = true;
        resultPane.classList.add('hidden');

        try {
            // Send to Spring Boot Backend
            const response = await fetch(`${API_URL}/scan`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    cardNumber: cardInput,
                    amount: parseFloat(amountInput),
                    location: locationInput
                })
            });

            if (!response.ok) throw new Error("Backend connection failed.");

            const data = await response.json();
            
            // Show Success/Error Alert based on fraud result
            if (data.status === "Fraud") {
                showAlert('error', 'Fraud Alert Triggered', 'Transaction blocked due to security rules.');
            } else {
                showAlert('success', 'Transaction Successful', 'Payment was processed safely.');
            }
            
            handleResult(data);
            
        } catch (error) {
            console.warn("Backend error, falling back to local fallback rules:", error);
            const fallbackResult = localFallbackRules(cardInput, amountInput, locationInput);
            
            if (fallbackResult.status === "Fraud") {
                showAlert('error', 'Fraud Activity Dropped', 'Local rules blocked the transaction.');
            } else {
                showAlert('success', 'System Scan Clear', 'Offline scan passed structure rules.');
            }
            
            handleResult(fallbackResult);
        } finally {
            btnText.textContent = 'Process Transaction';
            loader.classList.add('hidden');
            document.getElementById('btn-submit').disabled = false;
        }
    });
    
    function localFallbackRules(card, amount, location) {
        let status = "Safe";
        let reason = "Transaction passed local safety checks.";
        if (parseFloat(amount) > 50000) {
            status = "Fraud";
            reason = "Amount exceeds 50000 limit.";
        } else if (location.toLowerCase() === 'unknown') {
            status = "Fraud";
            reason = "Origin location marked as Unknown.";
        }
        return {
            id: Math.floor(Math.random() * 10000),
            cardNumber: card, amount: parseFloat(amount), location, status, reason,
            timestamp: new Date().toISOString()
        };
    }

    function handleResult(txData) {
        // Insert into local table
        const logEntry = {
            id: 'LOG-' + txData.id,
            timestamp: new Date(txData.timestamp).toLocaleString(),
            card: '**** **** **** ' + txData.cardNumber.slice(-4),
            amount: txData.amount.toFixed(2),
            location: txData.location,
            status: txData.status,
            reason: txData.reason
        };
        logs.unshift(logEntry);
        renderLogs();
        calculateStats();

        // Reveal Side Pane
        resultPane.classList.remove('hidden');
        resultContent.innerHTML = `
            <div class="result-block">
                <div class="result-badge ${txData.status === 'Fraud' ? 'fraud' : 'safe'}">
                    ${txData.status === 'Fraud' ? '❌ FRAUD DETECTED' : '✅ SAFE'}
                </div>
                <p class="result-reason"><strong>Reason:</strong> ${txData.reason}</p>
                <div style="margin-top: 15px; font-size: 0.9rem; color: var(--text-muted);">
                    Amount: $${txData.amount.toFixed(2)} <br> Location: ${txData.location}
                </div>
            </div>
        `;
        
        // Clear input form
        form.reset();
    }
    
    // Initial fetch from Java backend
    async function loadLogsFromServer() {
        try {
            const res = await fetch(API_URL);
            if(res.ok) {
                const data = await res.json();
                logs.length = 0;
                data.forEach(t => {
                    logs.push({
                        id: 'LOG-' + t.id,
                        timestamp: new Date(t.timestamp).toLocaleString(),
                        card: '**** **** **** ' + t.cardNumber.slice(-4),
                        amount: t.amount.toFixed(2),
                        location: t.location,
                        status: t.status,
                        reason: t.reason
                    });
                });
                renderLogs();
                calculateStats();
            }
        } catch(e) {
            console.log("No logs loaded from server (if offline).");
        }
    }

    function calculateStats() {
        stats.scanned = logs.length;
        stats.threats = logs.filter(l => l.status === 'Fraud').length;
        stats.safe = logs.filter(l => l.status === 'Safe').length;
        
        document.getElementById('stats-scanned').textContent = stats.scanned;
        document.getElementById('stats-threats').textContent = stats.threats;
        document.getElementById('stats-safe').textContent = stats.safe;
    }

    function renderLogs() {
        const tbody = document.getElementById('logs-body');
        const emptyState = document.getElementById('empty-logs');
        
        if (logs.length === 0) {
            emptyState.style.display = 'block';
            tbody.innerHTML = '';
            return;
        }

        emptyState.style.display = 'none';
        
        tbody.innerHTML = logs.map(log => {
            const rowClass = log.status === 'Fraud' ? 'row-fraud' : '';
            return `
            <tr class="${rowClass}">
                <td style="font-family: monospace;">${log.id}</td>
                <td>${log.timestamp}</td>
                <td style="font-family: monospace;">${log.card}</td>
                <td>$${log.amount}</td>
                <td>${log.location}</td>
                <td>
                    <span class="status-badge ${log.status.toLowerCase()}">${log.status}</span>
                </td>
                <td>${log.reason}</td>
            </tr>
            `;
        }).join('');
    }

    // Format strictly digits
    document.getElementById('card-number').addEventListener('input', (e) => {
        e.target.value = e.target.value.replace(/\D/g, '');
    });

    loadLogsFromServer();
});
