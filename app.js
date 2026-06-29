// Khởi tạo thư viện Markdown-It để render kết quả
const md = window.markdownit({
    html: true,
    linkify: true,
    typographer: true
});

// Các biến lưu trạng thái phần tử DOM
const apiKeyInput = document.getElementById('api-key-input');
const saveApiKeyBtn = document.getElementById('save-api-key-btn');
const apiStatusBadge = document.getElementById('api-status-badge');

const tabButtons = document.querySelectorAll('.tab-btn');
const tabPanels = document.querySelectorAll('.tab-panel');

// Tab Tin tức
const newsQueryInput = document.getElementById('news-query-input');
const searchNewsBtn = document.getElementById('search-news-btn');
const newsEmptyState = document.getElementById('news-empty-state');
const newsLoader = document.getElementById('news-loader');
const newsResultDisplay = document.getElementById('news-result-display');
const newsResultContent = document.getElementById('news-result-content');
const copyNewsBtn = document.getElementById('copy-news-btn');

// Tab Đọc Web
const readUrlInput = document.getElementById('read-url-input');
const readUrlBtn = document.getElementById('read-url-btn');
const readEmptyState = document.getElementById('read-empty-state');
const readLoader = document.getElementById('read-loader');
const readResultDisplay = document.getElementById('read-result-display');
const readResultContent = document.getElementById('read-result-content');
const copyReadBtn = document.getElementById('copy-read-btn');

const toast = document.getElementById('toast');

// Khởi chạy ban đầu
document.addEventListener('DOMContentLoaded', () => {
    // Khởi tạo icon Lucide
    lucide.createIcons();
    
    // Tải danh sách khóa API từ localStorage
    loadApiKey();
    
    // Đăng ký các sự kiện
    saveApiKeyBtn.addEventListener('click', saveApiKey);
    
    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    
    searchNewsBtn.addEventListener('click', handleSearchNews);
    readUrlBtn.addEventListener('click', handleReadUrl);
    
    copyNewsBtn.addEventListener('click', () => copyToClipboard(newsResultContent.innerText));
    copyReadBtn.addEventListener('click', () => copyToClipboard(readResultContent.innerText));
    
    // Cho phép nhấn Enter trong các ô nhập liệu
    newsQueryInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSearchNews();
    });
    readUrlInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleReadUrl();
    });
});

// Quản lý các khóa API
function loadApiKey() {
    const savedKeys = localStorage.getItem('gemini_api_keys');
    if (savedKeys) {
        try {
            const keysArray = JSON.parse(savedKeys);
            apiKeyInput.value = keysArray.join('\n');
            updateApiStatus(keysArray.length > 0, keysArray.length);
        } catch (e) {
            // Cú pháp cũ hoặc lỗi
            const savedKey = localStorage.getItem('gemini_api_key');
            if (savedKey) {
                apiKeyInput.value = savedKey;
                updateApiStatus(true, 1);
            } else {
                updateApiStatus(false, 0);
            }
        }
    } else {
        // Fallback kiểm tra khóa cũ
        const savedKey = localStorage.getItem('gemini_api_key');
        if (savedKey) {
            apiKeyInput.value = savedKey;
            updateApiStatus(true, 1);
        } else {
            updateApiStatus(false, 0);
        }
    }
}

function saveApiKey() {
    const rawValue = apiKeyInput.value.trim();
    const keysArray = rawValue.split('\n')
        .map(k => k.trim())
        .filter(k => k.length > 0);
        
    if (keysArray.length > 0) {
        localStorage.setItem('gemini_api_keys', JSON.stringify(keysArray));
        // Xóa khóa đơn bản cũ nếu có
        localStorage.removeItem('gemini_api_key');
        updateApiStatus(true, keysArray.length);
        showToast(`Đã lưu ${keysArray.length} API Key thành công!`);
    } else {
        localStorage.removeItem('gemini_api_keys');
        localStorage.removeItem('gemini_api_key');
        updateApiStatus(false, 0);
        showToast('Đã xóa danh sách API Key.', true);
    }
}

function updateApiStatus(connected, count = 0) {
    if (connected) {
        apiStatusBadge.className = 'status-badge status-connected';
        apiStatusBadge.querySelector('.status-text').innerText = `Sẵn sàng (${count} API Keys)`;
    } else {
        apiStatusBadge.className = 'status-badge status-disconnected';
        apiStatusBadge.querySelector('.status-text').innerText = 'Chưa cấu hình API Key';
    }
}

// Chuyển đổi tab
function switchTab(tabId) {
    tabButtons.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabId);
    });
    
    tabPanels.forEach(panel => {
        panel.classList.toggle('active', panel.id === tabId);
    });
}

// Lấy danh sách API Key đang lưu trữ
function getApiKeys() {
    const savedKeys = localStorage.getItem('gemini_api_keys');
    if (savedKeys) {
        try {
            const arr = JSON.parse(savedKeys);
            if (arr && arr.length > 0) return arr;
        } catch(e) {}
    }
    // Lấy khóa đơn cũ làm phương án dự phòng
    const savedKey = localStorage.getItem('gemini_api_key');
    if (savedKey) return [savedKey];
    
    showToast('Vui lòng cấu hình ít nhất một API Key ở cột bên trái!', true);
    return null;
}

// Gọi API Gemini đơn lẻ
async function fnCallGemini(apiKey, prompt, useSearch = false) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    
    const payload = {
        contents: [
            {
                parts: [
                    {
                        text: prompt
                    }
                ]
            }
        ]
    };
    
    if (useSearch) {
        payload.tools = [
            {
                google_search: {}
            }
        ];
    }
    
    const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
    });
    
    if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        const errMsg = errJson?.error?.message || `HTTP ${response.status}`;
        throw new Error(errMsg);
    }
    
    const data = await response.json();
    const outputText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!outputText) {
        throw new Error('Gemini API không phản hồi kết quả hợp lệ.');
    }
    
    return outputText;
}

// Vòng lặp xoay vòng các khóa API khi gặp lỗi hạn mức (429) hoặc khóa lỗi
async function fnCallGeminiWithRotation(prompt, useSearch = false) {
    const keys = getApiKeys();
    if (!keys || keys.length === 0) {
        throw new Error("Vui lòng nhập API Key!");
    }
    
    let lastError = null;
    for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        try {
            console.log(`Đang chạy yêu cầu với API Key #${i+1}/${keys.length}...`);
            const result = await fnCallGemini(key, prompt, useSearch);
            return result; // Thành công thì trả về kết quả ngay lập tức
        } catch (error) {
            console.warn(`Khóa #${i+1} lỗi: ${error.message}`);
            lastError = error;
            
            // Nếu lỗi do hết hạn mức (429) hoặc sai khóa (400), tiến hành thử khóa tiếp theo
            if (error.message.includes('429') || error.message.includes('API key') || error.message.includes('400') || error.message.includes('quota')) {
                showToast(`Khóa #${i+1} hết hạn mức/lỗi. Đang thử khóa #${i+2 <= keys.length ? i+2 : 1}...`, true);
                continue;
            } else {
                // Với các lỗi khác như mất mạng hoặc lỗi máy chủ Google, ta vẫn tiếp tục xoay vòng thử
                continue;
            }
        }
    }
    throw new Error(`Đã thử toàn bộ ${keys.length} API Key nhưng đều thất bại. Lỗi cuối cùng: ${lastError.message}`);
}

// Xử lý săn tin tức (Tab 1)
async function handleSearchNews() {
    const query = newsQueryInput.value.trim();
    if (!query) {
        showToast('Vui lòng nhập từ khóa tìm kiếm!', true);
        return;
    }
    
    // Thiết lập trạng thái UI Loading
    newsEmptyState.classList.add('hidden');
    newsResultDisplay.classList.add('hidden');
    newsLoader.classList.remove('hidden');
    searchNewsBtn.disabled = true;
    searchNewsBtn.innerText = 'Đang tìm kiếm...';
    
    try {
        const prompt = `Hãy tìm kiếm tin tức mới nhất về chủ đề '${query}' trên internet và tóm tắt lại các ý chính, các cập nhật quan trọng và thông tin mới nhất bằng tiếng Việt. Định dạng câu trả lời rõ ràng có tiêu đề, gạch đầu dòng các ý chính và nguồn dẫn tin nếu có.`;
        
        // Gọi hàm xoay vòng API Keys tự động
        const summary = await fnCallGeminiWithRotation(prompt, true);
        
        // Render kết quả từ Markdown sang HTML
        newsResultContent.innerHTML = md.render(summary);
        
        // Hiển thị UI kết quả
        newsLoader.classList.add('hidden');
        newsResultDisplay.classList.remove('hidden');
    } catch (error) {
        newsLoader.classList.add('hidden');
        newsEmptyState.classList.remove('hidden');
        showToast(`Lỗi: ${error.message}`, true);
    } finally {
        searchNewsBtn.disabled = false;
        searchNewsBtn.innerText = 'Tổng hợp tin';
    }
}

// Xử lý tóm tắt trang web (Tab 2)
async function handleReadUrl() {
    const url = readUrlInput.value.trim();
    if (!url) {
        showToast('Vui lòng dán địa chỉ liên kết trang web!', true);
        return;
    }
    
    // Thiết lập trạng thái UI Loading
    readEmptyState.classList.add('hidden');
    readResultDisplay.classList.add('hidden');
    readLoader.classList.remove('hidden');
    readUrlBtn.disabled = true;
    readUrlBtn.innerText = 'Đang cào dữ liệu...';
    
    try {
        // Cào nội dung bằng Jina Reader API (hoàn toàn miễn phí và không cần key)
        const jinaUrl = `https://r.jina.ai/${encodeURIComponent(url)}`;
        const jinaRes = await fetch(jinaUrl, { timeout: 30000 });
        
        if (!jinaRes.ok) {
            throw new Error(`Không thể cào dữ liệu qua Jina Reader (HTTP ${jinaRes.status})`);
        }
        
        const rawContent = await jinaRes.text();
        
        readUrlBtn.innerText = 'Đang phân tích tin...';
        
        const prompt = `Bạn là trợ lý đọc báo thông minh.\nDưới đây là nội dung thô của trang web: ${url}\n\n${rawContent.substring(0, 30000)}\n\nHãy tóm tắt lại bài viết trên một cách khách quan, chi tiết và đầy đủ các ý chính bằng tiếng Việt.`;
        
        // Gọi hàm xoay vòng API Keys tự động
        const summary = await fnCallGeminiWithRotation(prompt, false);
        
        // Render kết quả
        readResultContent.innerHTML = md.render(summary);
        
        // Hiển thị UI kết quả
        readLoader.classList.add('hidden');
        readResultDisplay.classList.remove('hidden');
    } catch (error) {
        readLoader.classList.add('hidden');
        readEmptyState.classList.remove('hidden');
        showToast(`Lỗi: ${error.message}`, true);
    } finally {
        readUrlBtn.disabled = false;
        readUrlBtn.innerText = 'Tóm tắt';
    }
}

// Tiện ích Toast thông báo
function showToast(message, isError = false) {
    toast.innerText = message;
    toast.style.borderLeftColor = isError ? 'var(--color-error)' : 'var(--color-accent)';
    toast.classList.remove('hidden');
    
    setTimeout(() => {
        toast.classList.add('hidden');
    }, 3000);
}

// Sao chép nội dung vào Clipboard
function copyToClipboard(text) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
        showToast('Đã sao chép nội dung vào clipboard!');
    }).catch(err => {
        showToast('Không thể sao chép: ' + err, true);
    });
}
