// login.js - SIMPLE login for Phase-1
document.addEventListener('DOMContentLoaded', function() {
    const form = document.getElementById('ownerForm');
    const usernameInput = document.getElementById('ownerUsername');
    const passwordInput = document.getElementById('ownerPassword');
    const messageDiv = document.getElementById('ownerMessage');
    
    // Password toggle
    document.querySelector('.password-toggle').addEventListener('click', function() {
        if (passwordInput.type === 'password') {
            passwordInput.type = 'text';
            this.innerHTML = '<span>👁</span> Hide';
        } else {
            passwordInput.type = 'password';
            this.innerHTML = '<span>👁</span> Show';
        }
    });
    
    // Form submission
    form.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        const username = usernameInput.value.trim();
        const password = passwordInput.value;
        
        if (!username || !password) {
            showMessage('Please enter both username and password', 'error');
            return;
        }
        
        // Disable button
        const submitBtn = form.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Logging in...';
        
        try {
            // Send login request
            const response = await fetch('/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: `username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`
            });
            
            if (response.redirected) {
                // Success - redirect to dashboard
                window.location.href = response.url;
            } else {
                showMessage('Invalid username or password', 'error');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Owner Sign In';
            }
        } catch (error) {
            showMessage('Login service unavailable', 'error');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Owner Sign In';
        }
    });
    
    function showMessage(text, type) {
        messageDiv.textContent = text;
        messageDiv.className = `message ${type}`;
        messageDiv.style.display = 'block';
    }
    
    // Auto-focus
    usernameInput.focus();
});