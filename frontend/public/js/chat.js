// chat.js - Visitor chat widget
document.addEventListener('DOMContentLoaded', function() {
    console.log('Chat widget initializing...');
    
    // DOM Elements
    const chatToggle = document.getElementById('chatToggle');
    const chatWindow = document.getElementById('chatWindow');
    const closeChat = document.getElementById('closeChat');
    const sendBtn = document.getElementById('sendBtn');
    const messageInput = document.getElementById('messageInput');
    const messagesContainer = document.getElementById('messagesContainer');
    const notificationBadge = document.getElementById('notificationBadge');
    
    // Check if Socket.IO is available
    if (typeof io === 'undefined') {
        console.error('Socket.IO not loaded! Check your HTML includes.');
        alert('Chat system error: Please refresh the page.');
        return;
    }
    
    // Socket.IO connection
    const socket = io();
    let currentSessionId = null;
    
    // Initialize chat
    function initChat() {
        console.log('Initializing chat...');
        
        // Get existing session from localStorage
        const savedSession = localStorage.getItem('chatSessionId');
        console.log('Saved session:', savedSession);
        
        // Initialize with server
        socket.emit('init', { sessionId: savedSession });
        
        // Setup socket events
        setupSocketEvents();
    }
    
    // Setup socket event handlers
    function setupSocketEvents() {
        socket.on('connect', () => {
            console.log('Connected to server with ID:', socket.id);
        });
        
        socket.on('session', (data) => {
            console.log('Session received:', data);
            currentSessionId = data.sessionId;
            localStorage.setItem('chatSessionId', currentSessionId);
            console.log('Current session:', currentSessionId);
        });
        
        socket.on('existingMessages', (messages) => {
            console.log('Loading existing messages:', messages.length);
            
            // Clear existing messages except welcome
            const welcomeMessage = messagesContainer.querySelector('.welcome-message');
            messagesContainer.innerHTML = '';
            if (welcomeMessage) {
                messagesContainer.appendChild(welcomeMessage);
            }
            
            // Load existing messages
            messages.forEach(msg => {
                addMessageToChat(msg.message, msg.sender, new Date(msg.ts));
            });
            scrollToBottom();
        });
        
        socket.on('chatMessage', (message) => {
            console.log('New message received:', message);
            
            // Owner messages should use 'owner' class, User messages use 'user' class
            addMessageToChat(message.message, message.sender, new Date(message.ts));
            
            // Show notification if chat is closed
            if (!chatWindow.classList.contains('active') && message.sender === 'Owner') {
                updateNotificationBadge(true);
            }
        });
        
        socket.on('disconnect', () => {
            console.log('Disconnected from server');
        });
        
        socket.on('connect_error', (error) => {
            console.error('Connection error:', error);
        });
    }
    
    // UI Functions
    function toggleChat() {
        const isOpening = !chatWindow.classList.contains('active'); // TRUE when opening
        
        chatWindow.classList.toggle('active');
        
        // Change icon based on whether chat is NOW open
        if (isOpening) {
            chatToggle.innerHTML = '<i class="fas fa-times"></i>'; // Show X when open
            resetNotificationBadge();
            messageInput.focus();
        } else {
            chatToggle.innerHTML = '<i class="fas fa-comment"></i>'; // Show comment when closed
        }
    }


    
    function addMessageToChat(text, sender, timestamp) {
        const messageWrapper = document.createElement('div');
        messageWrapper.className = 'message-wrapper';
        
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${sender === 'Owner' ? 'agent' : 'user'}`;
        
        const timeStr = timestamp ? timestamp.toLocaleTimeString([], { 
            hour: '2-digit', 
            minute: '2-digit' 
        }) : new Date().toLocaleTimeString([], { 
            hour: '2-digit', 
            minute: '2-digit' 
        });
        
        messageDiv.innerHTML = `
            <span class="message-text">${text}</span>
            <span class="message-time">${timeStr}</span>
        `;
        
        messageWrapper.appendChild(messageDiv);
        messagesContainer.appendChild(messageWrapper);
        scrollToBottom();
    }
        
    function sendMessage() {
        const message = messageInput.value.trim();
        if (!message || !currentSessionId) return;
        
        // Add message to UI immediately (echo) - Use 'user' for visitor
        addMessageToChat(message, 'User', new Date());
        
        // Send via socket
        socket.emit('chatMessage', {
            sessionId: currentSessionId,
            message: message
        });
        
        // Clear input
        messageInput.value = '';
        messageInput.style.height = 'auto';
    }
    
    function updateNotificationBadge(increment) {
        let count = parseInt(notificationBadge.textContent) || 0;
        if (increment) {
            count++;
            notificationBadge.textContent = count;
            notificationBadge.style.display = 'flex';
        }
    }
    
    function resetNotificationBadge() {
        notificationBadge.textContent = '0';
        notificationBadge.style.display = 'none';
    }
    
    function scrollToBottom() {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
    
    // Auto-resize textarea
    messageInput.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = (this.scrollHeight) + 'px';
    });
    
    // Event listeners
    chatToggle.addEventListener('click', toggleChat);
    closeChat.addEventListener('click', () => {
        chatWindow.classList.remove('active');
        chatToggle.style.display = 'flex';
    });
    sendBtn.addEventListener('click', sendMessage);
    
    messageInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });
    
    // Initialize chat
    initChat();
    console.log('Chat widget initialized.');
});