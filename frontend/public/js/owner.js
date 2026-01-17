// owner.js - Owner dashboard
document.addEventListener('DOMContentLoaded', function() {
    console.log('Owner dashboard initializing...');
    
    // DOM Elements
    const chatList = document.getElementById('chatList');
    const chatArea = document.getElementById('chatArea');
    const searchInput = document.getElementById('searchInput');
    const refreshBtn = document.querySelector('.refresh-btn');
    
    // Check if Socket.IO is available
    if (typeof io === 'undefined') {
        console.error('Socket.IO not loaded! Check your HTML includes.');
        alert('Dashboard error: Please refresh the page.');
        return;
    }
    
    // Socket.IO connection
    const socket = io();
    let currentSession = null;
    let allSessions = [];
    
    // Initialize dashboard
    function initDashboard() {
        console.log('Initializing dashboard...');
        
        // Join owner room
        socket.emit('ownerJoin');
        
        // Setup socket events
        setupSocketEvents();
        
        // Load all sessions
        loadSessions();
    }
    
    // Setup socket event handlers
    function setupSocketEvents() {
        socket.on('connect', () => {
            console.log('Owner connected to server with ID:', socket.id);
        });
        
        socket.on('userList', (sessions) => {
            console.log('User list updated:', sessions);
            allSessions = sessions;
            updateSessionList(sessions);
            updateStats(sessions);
        });
        
        socket.on('chatMessage', (message) => {
            console.log('New message received:', message);
            
            // If this message belongs to current session, display it
            if (currentSession && message.sessionId === currentSession.sessionId) {
                addMessageToChat(message.message, message.sender, new Date(message.ts));
                
                // Update last message in session list
                updateSessionLastMessage(message.sessionId, message.message);
            }
        });
        
        socket.on('disconnect', () => {
            console.log('Disconnected from server');
        });
    }
    
    // Load sessions from API
    async function loadSessions() {
        try {
            const response = await fetch('/api/sessions');
            const sessions = await response.json();
            console.log('Loaded sessions:', sessions);
            allSessions = sessions;
            updateSessionList(sessions);
            updateStats(sessions);
        } catch (error) {
            console.error('Failed to load sessions:', error);
        }
    }
    
    // Load messages for a session
    async function loadMessages(sessionId) {
        try {
            const response = await fetch(`/api/messages/${sessionId}`);
            const messages = await response.json();
            console.log('Loaded messages for session', sessionId, ':', messages.length);
            
            // Get messages container
            const messagesContainer = document.getElementById('messagesContainer');
            if (!messagesContainer) return;
            
            // Clear messages container
            messagesContainer.innerHTML = '';
            
            // Add messages to chat
            messages.forEach(msg => {
                const text = msg.message || msg.text;
                const sender = msg.sender || 'user';
                const time = msg.ts ? new Date(msg.ts) : new Date();

                addMessageToChat(text, sender, time);
            });
            
            scrollToBottom();
        } catch (error) {
            console.error('Failed to load messages:', error);
        }
    }
    
    // Update session list UI
    function updateSessionList(sessions) {
        chatList.innerHTML = '';
        sessions = sessions.filter(s => s && s.sessionId);
        if (!sessions || sessions.length === 0) {
            chatList.innerHTML = '<div class="no-sessions">No active conversations</div>';
            return;
        }
        
        sessions.forEach(session => {
            const sessionDiv = document.createElement('div');
            sessionDiv.className = 'chat-item';
            sessionDiv.dataset.sessionId = session.sessionId;
            
            // Check if session is online (last seen < 5 minutes)
            const lastSeen = session.lastSeen ? new Date(session.lastSeen) : new Date();
            const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
            const isOnline = lastSeen > fiveMinutesAgo;
            
            // Use session name or default to "Visitor"
            const sessionName = session.name || 'Visitor';
            
            sessionDiv.innerHTML = `
                <div class="chat-header">
                    <div class="user-info">
                        <div class="user-avatar">${sessionName.charAt(0)}</div>
                        <div>
                            <div class="user-name">${sessionName}</div>
                            <div class="session-id">${session.sessionId}</div>
                        </div>
                    </div>
                    <div class="session-status ${isOnline ? 'online' : 'offline'}">
                        ${isOnline ? '● Online' : '○ Offline'}
                    </div>
                </div>
                <div class="last-message">Click to load messages...</div>
            `;
            
            sessionDiv.addEventListener('click', () => selectSession(session));
            chatList.appendChild(sessionDiv);
        });
    }
    
    // Select a session
    function selectSession(session) {
        if (!session || !session.sessionId) return;
        console.log('Selected session:', session);
        
        // Remove active class from all sessions
        document.querySelectorAll('.chat-item').forEach(item => {
            item.classList.remove('active');
        });
        
        // Add active class to selected session
        const selectedItem = document.querySelector(`[data-session-id="${session.sessionId}"]`);
        if (selectedItem) {
            selectedItem.classList.add('active');
        }
        
        // Set current session
        currentSession = session;
        
        // Update chat header
        updateChatHeader(session);
        
        // Load messages for this session
        loadMessages(session.sessionId);
    }
    
    // Update chat header
    function updateChatHeader(session) {
        const lastSeen = session.lastSeen ? new Date(session.lastSeen) : new Date();
        const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
        const isOnline = lastSeen > fiveMinutesAgo;
        const sessionName = session.name || 'Visitor';
        
        chatArea.innerHTML = `
            <div class="chat-header-active">
                <div class="chat-header-left">
                    <div class="chat-title">${sessionName}</div>
                    <div class="chat-status">${isOnline ? '● Online' : '○ Offline'}</div>
                </div>
                <div class="chat-actions">
                    <button class="action-btn" title="Refresh" id="refreshMessages">
                        <i class="fas fa-sync-alt"></i>
                    </button>
                </div>
            </div>
            <div class="messages-container" id="messagesContainer"></div>
            <div class="message-input-container">
                <textarea 
                    id="messageInput" 
                    placeholder="Type your reply..." 
                    rows="1"
                ></textarea>
                <button id="sendBtn" class="send-btn">
                    <i class="fas fa-paper-plane"></i>
                </button>
            </div>
        `;
        
        // Get new elements
        const messageInput = document.getElementById('messageInput');
        const sendBtn = document.getElementById('sendBtn');
        const refreshMessagesBtn = document.getElementById('refreshMessages');
        
        // Add auto-resize to textarea
        messageInput.addEventListener('input', function() {
            this.style.height = 'auto';
            this.style.height = (this.scrollHeight) + 'px';
        });
        
        // Add event listener to send button
        sendBtn.addEventListener('click', sendMessage);
        
        // Add Enter key listener
        messageInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
            }
        });
        
        // Add refresh button listener
        refreshMessagesBtn.addEventListener('click', () => {
            if (currentSession) {
                loadMessages(currentSession.sessionId);
            }
        });
        
        // Focus on input
        setTimeout(() => {
            messageInput.focus();
        }, 100);
    }
    
    // Send message as owner
    // In sendMessage function, update the echo:
    function sendMessage() {
        const messageInput = document.getElementById('messageInput');
        if (!currentSession || !messageInput || !messageInput.value.trim()) return;
        
        const message = messageInput.value.trim();
        
        // Add message to UI immediately (echo) - WhatsApp style
        const messagesContainer = document.getElementById('messagesContainer');
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message owner';
        const timeStr = new Date().toLocaleTimeString([], { 
            hour: '2-digit', 
            minute: '2-digit' 
        });
        
        messageDiv.innerHTML = `
            <span class="message-content">${message}</span>
            <span class="message-time">${timeStr}</span>
        `;
        
        messagesContainer.appendChild(messageDiv);
        scrollToBottom();
        
        // Send via socket
        socket.emit('ownerMessage', {
            sessionId: currentSession.sessionId,
            message: message
        });
        
        // Clear input
        messageInput.value = '';
        messageInput.style.height = 'auto';
        messageInput.focus();
    }
    
    // Add message to chat UI
    function addMessageToChat(text, sender, timestamp) {
        const messagesContainer = document.getElementById('messagesContainer');
        if (!messagesContainer) return;
        
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${sender.toLowerCase()}`;
        
        const timeStr = timestamp.toLocaleTimeString([], { 
            hour: '2-digit', 
            minute: '2-digit' 
        });
        
        messageDiv.innerHTML = `
            <span class="message-content">${text}</span>
            <span class="message-time">${timeStr}</span>
        `;
        
        messagesContainer.appendChild(messageDiv);
        scrollToBottom();
    }
    
    // Update session last message in list
    function updateSessionLastMessage(sessionId, message) {
        const sessionItem = document.querySelector(`[data-session-id="${sessionId}"] .last-message`);
        if (sessionItem) {
            if (!message) return;
            sessionItem.textContent = message.length > 50 
                ? message.substring(0, 50) + '...' 
                : message;
        }
    }
    
    // Update statistics
    function updateStats(sessions) {
        if (!sessions) return;
        
        const onlineCount = sessions.filter(session => {
            const lastSeen = session.lastSeen ? new Date(session.lastSeen) : new Date(0);
            const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
            return lastSeen > fiveMinutesAgo;
        }).length;
        
        const activeChatsCount = document.getElementById('active-chats');
        const pendingChatsCount = document.getElementById('pending-chats');
        
        if (activeChatsCount) activeChatsCount.textContent = onlineCount;
        if (pendingChatsCount) pendingChatsCount.textContent = sessions.length;
    }
    
    function scrollToBottom() {
        const messagesContainer = document.getElementById('messagesContainer');
        if (messagesContainer) {
            messagesContainer.scrollTop = messagesContainer.scrollHeight;
        }
    }
    
    // Search functionality
    searchInput.addEventListener('input', function() {
        const searchTerm = this.value.toLowerCase();
        if (!allSessions) return;
        
        const filteredSessions = allSessions.filter(session => {
            const sessionName = session.name || 'Visitor';
            return sessionName.toLowerCase().includes(searchTerm) ||
                   session.sessionId.toLowerCase().includes(searchTerm);
        });
        updateSessionList(filteredSessions);
    });
    
    // Refresh button
    refreshBtn.addEventListener('click', loadSessions);
    
    // Initialize dashboard
    initDashboard();
    console.log('Owner dashboard initialized.');
});