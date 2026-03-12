document.addEventListener('DOMContentLoaded', () => {
    let API_KEY = localStorage.getItem('ktai_api_key') || '';
    if (window.marked) marked.setOptions({ breaks: true, gfm: true });

    // Elements
    const chatContainer = document.getElementById('chat-container');
    const welcomeScreen = document.getElementById('welcome-screen');
    const chatInput = document.getElementById('chat-input');
    const btnSend = document.getElementById('btn-send');
    const btnStop = document.getElementById('btn-stop');
    const btnNewChat = document.getElementById('btn-new-chat');
    const historyList = document.getElementById('history-list');
    
    // Elements mới cho Voice & File
    const btnMic = document.getElementById('btn-mic');
    const btnAttach = document.getElementById('btn-attach');
    const fileInput = document.getElementById('file-input');
    const filePreviewContainer = document.getElementById('file-preview-container');

    let abortController = null;
    let chatSessions = [];
    let currentSessionId = localStorage.getItem('ktai_current_session');
    let selectedFiles = []; // Mảng chứa file người dùng chọn

    // Khởi tạo
    try {
        const stored = localStorage.getItem('ktai_sessions');
        if (stored) chatSessions = JSON.parse(stored);
    } catch(e) { chatSessions = []; }

    if (chatSessions.length === 0) createNewSession(false);
    else if (!currentSessionId || !chatSessions.find(s => s.id === currentSessionId)) {
        currentSessionId = chatSessions[0].id;
    }

    function saveSessions() {
        localStorage.setItem('ktai_sessions', JSON.stringify(chatSessions));
        localStorage.setItem('ktai_current_session', currentSessionId);
    }

    function createNewSession(switchUI = true) {
        const newId = 'session_' + Date.now();
        chatSessions.push({ id: newId, title: 'Đoạn chat mới', history: [] });
        currentSessionId = newId;
        saveSessions();
        if (switchUI) { renderSidebar(); clearChatUI(); }
        closeSidebarMobile();
    }

    // --- TÍNH NĂNG XÓA LỊCH SỬ CHAT ---
    function renderSidebar() {
        historyList.innerHTML = '';
        const reversed = [...chatSessions].reverse();
        reversed.forEach(session => {
            const item = document.createElement('div');
            item.className = `history-item ${session.id === currentSessionId ? 'active' : ''}`;
            
            // Thêm nội dung và nút xóa
            item.innerHTML = `
                <i class="fa-regular fa-message"></i> 
                <span style="flex:1; overflow:hidden; text-overflow:ellipsis;">${session.title}</span>
                <button class="btn-delete-chat" title="Xóa chat"><i class="fa-solid fa-trash-can"></i></button>
            `;
            
            // Xử lý chuyển tab chat
            item.addEventListener('click', (e) => {
                if(!e.target.closest('.btn-delete-chat')) {
                    switchSession(session.id); closeSidebarMobile();
                }
            });

            // Xử lý nút xóa
            const delBtn = item.querySelector('.btn-delete-chat');
            delBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if(confirm('Bạn có chắc muốn xóa đoạn chat này?')) {
                    chatSessions = chatSessions.filter(s => s.id !== session.id);
                    if(chatSessions.length === 0) createNewSession(false);
                    else if(currentSessionId === session.id) currentSessionId = chatSessions[chatSessions.length - 1].id;
                    saveSessions(); renderSidebar();
                    if(currentSessionId === chatSessions[chatSessions.length - 1].id) { clearChatUI(); loadMessages(); }
                }
            });

            historyList.appendChild(item);
        });
    }

    function clearChatUI() {
        document.querySelectorAll('.message-wrapper').forEach(el => el.remove());
        selectedFiles = []; renderFilePreviews(); // Xóa file đang chọn dở
        const session = chatSessions.find(s => s.id === currentSessionId);
        welcomeScreen.style.display = (session && session.history.length === 0) ? 'block' : 'none';
    }

    function switchSession(id) {
        if (currentSessionId === id) return;
        currentSessionId = id;
        saveSessions(); renderSidebar(); clearChatUI(); loadMessages();
    }

    function loadMessages() {
        const session = chatSessions.find(s => s.id === currentSessionId);
        if (session && session.history.length > 0) {
            welcomeScreen.style.display = 'none';
            session.history.forEach(msg => {
                const text = msg.parts.map(p => p.text || '[Tệp đính kèm]').join('\n');
                if(text) appendMessage(msg.role === 'user' ? 'user' : 'ai', text, true);
            });
            if (window.MathJax) MathJax.typesetPromise();
        }
    }

    function appendMessage(sender, text, isHistory = false) {
        welcomeScreen.style.display = 'none';
        const wrapper = document.createElement('div');
        wrapper.className = `message-wrapper ${sender}`;
        
        const avatarStr = sender === 'user' ? '<i class="fa-solid fa-user"></i>' : '<i class="fa-solid fa-square-root-variable"></i>';
        let contentHTML = window.marked ? marked.parse(text) : text;
        
        wrapper.innerHTML = `<div class="avatar">${avatarStr}</div><div class="message-content">${contentHTML}</div>`;
        chatContainer.appendChild(wrapper);
        
        wrapper.querySelectorAll('pre code').forEach(block => { if (window.hljs) hljs.highlightElement(block); });
        chatContainer.scrollTop = chatContainer.scrollHeight;
        return wrapper;
    }

    // --- TÍNH NĂNG ĐÍNH KÈM FILE ---
    btnAttach.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => handleFiles(e.target.files));

    function handleFiles(files) {
        if (!files || files.length === 0) return;
        for(let file of files) {
            if (file.size > 5 * 1024 * 1024) { alert(`File ${file.name} quá 5MB`); continue; }
            selectedFiles.push(file);
        }
        renderFilePreviews();
        chatInput.focus();
    }

    function renderFilePreviews() {
        filePreviewContainer.innerHTML = '';
        if (selectedFiles.length === 0) { filePreviewContainer.style.display = 'none'; return; }
        filePreviewContainer.style.display = 'flex';
        
        selectedFiles.forEach((file, index) => {
            const isImage = file.type.startsWith('image/');
            const chip = document.createElement('div');
            chip.className = 'file-chip';
            chip.innerHTML = `
                <i class="fa-solid ${isImage ? 'fa-image' : 'fa-file-lines'}"></i>
                <span style="max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${file.name}</span>
                <button data-index="${index}" class="btn-remove-file"><i class="fa-solid fa-xmark"></i></button>
            `;
            filePreviewContainer.appendChild(chip);
        });

        document.querySelectorAll('.btn-remove-file').forEach(btn => btn.addEventListener('click', function() {
            selectedFiles.splice(parseInt(this.getAttribute('data-index')), 1); renderFilePreviews();
        }));
    }

    function readFileAsBase64(file) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]); reader.onerror = e => reject(e); reader.readAsDataURL(file); }); }
    function readFileAsText(file) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = e => reject(e); reader.readAsText(file); }); }


    // --- GỬI TIN NHẮN & BẮT LỖI CHI TIẾT ---
    async function sendMessage() {
        const text = chatInput.value.trim();
        if (!text && selectedFiles.length === 0) return;

        // Lưu tệp đang có để xử lý
        let filesToProcess = [...selectedFiles];
        let displayText = text || "Hãy phân tích file đính kèm.";
        
        chatInput.value = ''; chatInput.style.height = 'auto'; 
        selectedFiles = []; renderFilePreviews(); fileInput.value = '';

        appendMessage('user', displayText, false);
        const session = chatSessions.find(s => s.id === currentSessionId);
        
        if (session.history.length === 0) {
            session.title = displayText.length > 20 ? displayText.substring(0,20) + '...' : displayText;
            renderSidebar();
        }
        
        let userParts = [];
        if (text) userParts.push({ text: text });
        else if (filesToProcess.length > 0) userParts.push({ text: "Hãy phân tích file này." });

        // Xử lý file gửi đi
        for(let file of filesToProcess) {
            if (file.type.startsWith('image/')) {
                const base64Data = await readFileAsBase64(file);
                userParts.push({ inlineData: { mimeType: file.type, data: base64Data } });
            } else {
                const fileContent = await readFileAsText(file);
                userParts.push({ text: `\n\n--- FILE: ${file.name} ---\n\`\`\`\n${fileContent}\n\`\`\`` });
            }
        }
        
        session.history.push({ role: "user", parts: userParts });
        saveSessions();

        const aiWrapper = document.createElement('div');
        aiWrapper.className = `message-wrapper ai`;
        aiWrapper.innerHTML = `<div class="avatar"><i class="fa-solid fa-square-root-variable"></i></div><div class="message-content streaming"><div class="typing-indicator"><span></span><span></span><span></span></div></div>`;
        chatContainer.appendChild(aiWrapper); chatContainer.scrollTop = chatContainer.scrollHeight;

        btnSend.style.display = 'none'; btnStop.style.display = 'block';
        abortController = new AbortController();
        let fullText = "";

        const systemInstruction = "Bạn là KT AI, một trợ lý AI thông minh chuyên hỗ trợ giải toán, thuật toán. Giải thích chi tiết, từng bước một. Luôn sử dụng Markdown và LaTeX (đặt trong dấu $ hoặc $$) để hiển thị công thức.";
        const isOnline = window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1' && window.location.protocol !== 'file:';
        const url = isOnline ? '/api/chat' : `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse&key=${API_KEY}`;

        try {
            if(!isOnline && !API_KEY) throw new Error("Chưa có API Key. Vui lòng bấm vào bánh răng góc phải để nhập Key.");

            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ systemInstruction: { parts: [{ text: systemInstruction }] }, contents: session.history }),
                signal: abortController.signal
            });

            // BẮT LỖI CHI TIẾT TẠI ĐÂY
            if (!response.ok) {
                if (response.status === 429) throw new Error("**Lỗi 429:** Chìa khóa (API Key) của bạn đã hết hạn mức sử dụng (Quá nhiều yêu cầu). Vui lòng đợi 1 phút hoặc tạo API Key mới.");
                if (response.status === 400) throw new Error("**Lỗi 400:** Yêu cầu không hợp lệ. Có thể file đính kèm quá lớn hoặc định dạng không được Gemini hỗ trợ.");
                if (response.status === 403) throw new Error("**Lỗi 403:** API Key không hợp lệ hoặc đã bị khóa.");
                const errText = await response.text();
                throw new Error(`**Lỗi ${response.status}:** Máy chủ từ chối kết nối. (${errText})`);
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder("utf-8");
            let buffer = "";
            const contentDiv = aiWrapper.querySelector('.message-content');

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split(/\r?\n/);
                buffer = lines.pop();

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const dataStr = line.substring(6);
                        if (dataStr.trim() === "[DONE]") continue;
                        try {
                            const dataObj = JSON.parse(dataStr);
                            if (dataObj.candidates && dataObj.candidates[0].content) {
                                fullText += dataObj.candidates[0].content.parts[0].text;
                                contentDiv.innerHTML = window.marked ? marked.parse(fullText) : fullText;
                                chatContainer.scrollTop = chatContainer.scrollHeight;
                            }
                        } catch (e) {}
                    }
                }
            }
            
            contentDiv.classList.remove('streaming');
            contentDiv.querySelectorAll('pre code').forEach(block => { if (window.hljs) hljs.highlightElement(block); });
            if (window.MathJax) MathJax.typesetPromise([contentDiv]).catch(err => console.log(err));

            // Chỉ lưu text phản hồi, loại bỏ file để nhẹ máy
            const cleanUserParts = userParts.filter(part => !part.inlineData); 
            session.history[session.history.length - 1].parts = cleanUserParts;
            
            session.history.push({ role: "model", parts: [{ text: fullText }] });
            saveSessions();

        } catch (err) {
            const contentDiv = aiWrapper.querySelector('.message-content');
            contentDiv.classList.remove('streaming');
            if (err.name === 'AbortError') {
                fullText += "\n\n*[Đã dừng AI]*";
                contentDiv.innerHTML = window.marked ? marked.parse(fullText) : fullText;
            } else {
                // Hiển thị thông báo lỗi rõ ràng ra UI
                contentDiv.innerHTML = `<div style="color: #ef4444; background: rgba(239, 68, 68, 0.1); padding: 10px; border-radius: 8px; border: 1px solid #ef4444;">${window.marked ? marked.parse(err.message) : err.message}</div>`;
                // Nếu lỗi, xóa câu hỏi vừa rồi khỏi lịch sử để không bị lưu lỗi
                session.history.pop(); 
            }
        } finally {
            btnSend.style.display = 'block'; btnStop.style.display = 'none';
        }
    }

    // --- TÍNH NĂNG NHẬN DIỆN GIỌNG NÓI ---
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    let isRecording = false;

    if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.lang = 'vi-VN'; recognition.continuous = false; recognition.interimResults = true;
        
        recognition.onstart = () => { isRecording = true; btnMic.classList.add('recording'); chatInput.placeholder = "Đang nghe bạn nói..."; };
        recognition.onresult = (event) => {
            let currentTranscript = '';
            for (let i = event.resultIndex; i < event.results.length; i++) currentTranscript += event.results[i][0].transcript;
            chatInput.value = currentTranscript; chatInput.style.height = 'auto'; chatInput.style.height = chatInput.scrollHeight + 'px';
        };
        recognition.onerror = () => stopRecording();
        recognition.onend = () => stopRecording();
        
        function stopRecording() { isRecording = false; btnMic.classList.remove('recording'); chatInput.placeholder = "Nhập bài toán hoặc câu hỏi..."; }
        btnMic.addEventListener('click', () => { isRecording ? recognition.stop() : recognition.start(); });
    } else {
        btnMic.style.display = 'none'; // Ẩn nút mic nếu trình duyệt không hỗ trợ
    }

    // Sự kiện
    chatInput.addEventListener('input', function() { this.style.height = 'auto'; this.style.height = (this.scrollHeight < 150 ? this.scrollHeight : 150) + 'px'; });
    chatInput.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } });
    btnSend.addEventListener('click', sendMessage);
    btnStop.addEventListener('click', () => { if(abortController) abortController.abort(); });
    btnNewChat.addEventListener('click', () => createNewSession(true));

    document.querySelectorAll('.chip').forEach(chip => { chip.addEventListener('click', () => { chatInput.value = chip.getAttribute('data-text'); chatInput.focus(); }); });

    const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
    const sidebar = document.getElementById('sidebar');
    if(btnToggleSidebar) btnToggleSidebar.addEventListener('click', () => sidebar.classList.toggle('open'));
    function closeSidebarMobile() { if(window.innerWidth <= 768 && sidebar) sidebar.classList.remove('open'); }

    document.getElementById('btn-settings').addEventListener('click', () => {
        const key = prompt("⚙️ Nhập Gemini API Key của bạn:", API_KEY);
        if (key !== null) { API_KEY = key.trim(); localStorage.setItem('ktai_api_key', API_KEY); }
    });

    renderSidebar(); loadMessages();
    // --- TÍNH NĂNG TÍCH HỢP GEOGEBRA ---
    const btnGeogebra = document.getElementById('btn-geogebra');
    const btnCloseGeogebra = document.getElementById('btn-close-geogebra');
    const geogebraModal = document.getElementById('geogebra-modal');
    
    let isGgbInitialized = false;

    // Sự kiện mở GeoGebra
    btnGeogebra.addEventListener('click', () => {
        geogebraModal.classList.remove('hidden');
        
        // Chỉ khởi tạo 1 lần để tiết kiệm tài nguyên
        if (!isGgbInitialized) {
            // Tham số cấu hình GeoGebra
            const parameters = {
                "id": "ggbApplet",
                "width": document.getElementById('ggb-element').clientWidth,
                "height": document.getElementById('ggb-element').clientHeight,
                "showMenuBar": true,       // Hiện thanh menu
                "showAlgebraInput": true,  // Hiện khung nhập đại số
                "showToolBar": true,       // Hiện thanh công cụ vẽ
                "customToolBar": "0 73 62 | 1 501 67 , 5 19 , 72 75 76 | 2 15 45 , 18 65 , 7 37 | 4 3 8 9 , 13 44 , 58 , 47 | 16 51 64 , 70 | 10 34 53 11 , 24  20 22 , 21 23 | 55 56 57 , 12 | 36 46 , 38 49  50 , 71  14  68 | 30 29 54 32 31 33 | 25 17 26 60 52 61 | 40 41 42 , 27 28 35 , 6",
                "showResetIcon": true,
                "enableLabelDrags": false,
                "enableShiftDragZoom": true,
                "enableRightClick": true,
                "errorDialogsActive": false,
                "useBrowserForJS": false,
                "preventFocus": true,      // Tránh cướp focus của chat
                "showZoomButtons": true,
                "appName": "classic",      // Dùng bản Classic đầy đủ
                "language": "vi"           // Ngôn ngữ Tiếng Việt
            };

            const applet = new GGBApplet(parameters, true);
            applet.inject('ggb-element');
            isGgbInitialized = true;
        }
    });

    // Sự kiện đóng GeoGebra
    btnCloseGeogebra.addEventListener('click', () => {
        geogebraModal.classList.add('hidden');
    });

    // Tự động điều chỉnh kích thước GeoGebra khi thay đổi kích thước cửa sổ
    window.addEventListener('resize', () => {
        if (isGgbInitialized && !geogebraModal.classList.contains('hidden')) {
            const api = window.ggbApplet; // API toàn cục của GeoGebra
            if (api) {
                const container = document.getElementById('ggb-element');
                api.setSize(container.clientWidth, container.clientHeight);
            }
        }
    });
    // --- TÍNH NĂNG BẢNG VẼ TAY ---
    const btnDraw = document.getElementById('btn-draw');
    const drawModal = document.getElementById('draw-modal');
    const btnCloseDraw = document.getElementById('btn-close-draw');
    const canvas = document.getElementById('drawing-canvas');
    const ctx = canvas.getContext('2d');
    const colorPicker = document.getElementById('color-picker');
    const btnClearCanvas = document.getElementById('btn-clear-canvas');
    const btnSendCanvas = document.getElementById('btn-send-canvas');

    let painting = false;

    // Hàm tô nền trắng cho Canvas (để khi xuất file không bị nền trong suốt)
    function fillWhiteBackground() {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Thiết lập kích thước Canvas khớp với khung chứa
    function resizeCanvas() {
        const container = canvas.parentElement;
        canvas.width = container.clientWidth;
        canvas.height = container.clientHeight;
        fillWhiteBackground(); // Đặt nền trắng mỗi khi resize
    }

    // Mở bảng vẽ
    btnDraw.addEventListener('click', () => {
        drawModal.classList.remove('hidden');
        resizeCanvas();
    });

    // Đóng bảng vẽ
    btnCloseDraw.addEventListener('click', () => {
        drawModal.classList.add('hidden');
    });

    // Xóa bảng vẽ
    btnClearCanvas.addEventListener('click', () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        fillWhiteBackground();
    });

    // --- CÁC HÀM XỬ LÝ VẼ (Hỗ trợ cả Chuột và Cảm ứng) ---
    function startPosition(e) {
        painting = true;
        draw(e);
    }

    function endPosition() {
        painting = false;
        ctx.beginPath(); // Ngắt nét vẽ để không nối với nét tiếp theo
    }

    function draw(e) {
        if (!painting) return;
        
        e.preventDefault(); // Ngăn cuộn trang trên điện thoại
        
        // Lấy tọa độ tương đối với canvas
        const rect = canvas.getBoundingClientRect();
        let clientX, clientY;

        // Xử lý sự kiện cảm ứng (Touch) hoặc Chuột (Mouse)
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else {
            clientX = e.clientX;
            clientY = e.clientY;
        }

        const x = clientX - rect.left;
        const y = clientY - rect.top;

        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.strokeStyle = colorPicker.value;

        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y);
    }

    // Sự kiện Chuột
    canvas.addEventListener('mousedown', startPosition);
    canvas.addEventListener('mouseup', endPosition);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseleave', endPosition);

    // Sự kiện Cảm ứng (Điện thoại/Máy tính bảng)
    canvas.addEventListener('touchstart', startPosition, { passive: false });
    canvas.addEventListener('touchend', endPosition);
    canvas.addEventListener('touchmove', draw, { passive: false });

    // Cập nhật lại kích thước khi xoay màn hình điện thoại hoặc thu phóng
    window.addEventListener('resize', () => {
        if (!drawModal.classList.contains('hidden')) {
            // Lưu lại nội dung cũ trước khi resize
            const tempCanvas = document.createElement('canvas');
            const tempCtx = tempCanvas.getContext('2d');
            tempCanvas.width = canvas.width;
            tempCanvas.height = canvas.height;
            tempCtx.drawImage(canvas, 0, 0);
            
            resizeCanvas();
            ctx.drawImage(tempCanvas, 0, 0); // Vẽ lại nội dung cũ
        }
    });

    // --- CHUYỂN ẢNH VẼ VÀO KHUNG CHAT ---
    // Hàm chuyển đổi data URL sang File object
    function dataURLtoFile(dataurl, filename) {
        let arr = dataurl.split(','),
            mime = arr[0].match(/:(.*?);/)[1],
            bstr = atob(arr[1]), 
            n = bstr.length, 
            u8arr = new Uint8Array(n);
            
        while(n--){
            u8arr[n] = bstr.charCodeAt(n);
        }
        return new File([u8arr], filename, {type: mime});
    }

    btnSendCanvas.addEventListener('click', () => {
        // Lấy dữ liệu ảnh dưới dạng base64
        const dataURL = canvas.toDataURL('image/png');
        
        // Chuyển thành File Object và tạo tên file ngẫu nhiên
        const fileName = `hinh_ve_${Date.now()}.png`;
        const file = dataURLtoFile(dataURL, fileName);
        
        // Thêm vào mảng file hiện tại của hệ thống (bạn đã viết sẵn từ trước)
        selectedFiles.push(file);
        
        // Gọi lại hàm hiển thị preview file của bạn
        renderFilePreviews();
        
        // Đóng bảng vẽ và tự động focus vào ô nhập liệu
        drawModal.classList.add('hidden');
        chatInput.focus();
    });
});