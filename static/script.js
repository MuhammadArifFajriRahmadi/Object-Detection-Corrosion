// Corrosion Detection AI - JavaScript

document.addEventListener('DOMContentLoaded', function () {
    // Elements
    const navLinks = document.querySelectorAll('.nav-link');
    const uploadTab = document.getElementById('upload-tab');
    const realtimeTab = document.getElementById('realtime-tab');
    const uploadZone = document.getElementById('upload-zone');
    const fileInput = document.getElementById('file-input');
    const previewContainer = document.getElementById('preview-container');
    const originalImage = document.getElementById('original-image');
    const resultImage = document.getElementById('result-image');
    const resultsContent = document.getElementById('results-content');
    const resetBtn = document.getElementById('reset-btn');
    const loadingOverlay = document.getElementById('loading-overlay');

    // Camera elements
    const startCameraBtn = document.getElementById('start-camera');
    const stopCameraBtn = document.getElementById('stop-camera');
    const captureBtn = document.getElementById('capture-btn');
    const cameraFeed = document.getElementById('camera-feed');
    const cameraPlaceholder = document.getElementById('camera-placeholder');
    const cameraOverlay = document.getElementById('camera-overlay');
    const realtimeResults = document.getElementById('realtime-results');
    const realtimeResultsContent = document.getElementById('realtime-results-content');
    const cameraSelect = document.getElementById('camera-select');

    let cameraActive = false;
    let cameraInterval = null;

    // Load available cameras
    async function loadCameras() {
        try {
            const response = await fetch('/cameras');
            const data = await response.json();

            cameraSelect.innerHTML = '';

            if (data.cameras.length === 0) {
                cameraSelect.innerHTML = '<option value="">Tidak ada kamera terdeteksi</option>';
                return;
            }

            data.cameras.forEach(cam => {
                const option = document.createElement('option');
                option.value = cam.index;
                option.textContent = `Camera ${cam.index}${cam.index === 0 ? ' (DroidCam/Virtual)' : ' (Built-in/USB)'}`;
                if (cam.index === data.current) {
                    option.selected = true;
                }
                cameraSelect.appendChild(option);
            });
        } catch (error) {
            console.error('Error loading cameras:', error);
            cameraSelect.innerHTML = '<option value="">Error memuat kamera</option>';
        }
    }

    // Load cameras on page load
    loadCameras();

    // Camera selection change
    cameraSelect.addEventListener('change', async function () {
        const selectedIndex = parseInt(this.value);
        if (isNaN(selectedIndex)) return;

        // If camera is running, stop it first
        if (cameraActive) {
            stopCamera();
        }

        try {
            await fetch(`/select_camera/${selectedIndex}`, { method: 'POST' });
            console.log('Camera changed to index:', selectedIndex);
        } catch (error) {
            console.error('Error selecting camera:', error);
        }
    });

    // Create particles
    function createParticles() {
        const particles = document.getElementById('particles');
        for (let i = 0; i < 30; i++) {
            const particle = document.createElement('div');
            particle.className = 'particle';
            particle.style.left = Math.random() * 100 + '%';
            particle.style.top = Math.random() * 100 + '%';
            particle.style.animationDelay = Math.random() * 15 + 's';
            particle.style.animationDuration = 10 + Math.random() * 10 + 's';
            particles.appendChild(particle);
        }
    }
    createParticles();

    // Tab navigation
    navLinks.forEach(link => {
        link.addEventListener('click', function (e) {
            e.preventDefault();
            const tab = this.dataset.tab;

            navLinks.forEach(l => l.classList.remove('active'));
            this.classList.add('active');

            if (tab === 'upload') {
                uploadTab.classList.add('active');
                realtimeTab.classList.remove('active');
                stopCamera();
            } else {
                realtimeTab.classList.add('active');
                uploadTab.classList.remove('active');
            }
        });
    });

    // Upload zone events
    uploadZone.addEventListener('click', () => fileInput.click());

    uploadZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadZone.classList.add('dragover');
    });

    uploadZone.addEventListener('dragleave', () => {
        uploadZone.classList.remove('dragover');
    });

    uploadZone.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadZone.classList.remove('dragover');
        const files = e.dataTransfer.files;
        if (files.length > 0) handleFile(files[0]);
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) handleFile(e.target.files[0]);
    });

    // Handle file upload
    function handleFile(file) {
        if (!file.type.startsWith('image/')) {
            alert('Mohon upload file gambar!');
            return;
        }

        showLoading();

        const reader = new FileReader();
        reader.onload = function (e) {
            originalImage.src = e.target.result;
            detectCorrosion(e.target.result);
        };
        reader.readAsDataURL(file);
    }

    // Detect corrosion API call
    async function detectCorrosion(imageData) {
        try {
            const response = await fetch('/detect', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ image_data: imageData })
            });

            const data = await response.json();
            hideLoading();

            if (data.success) {
                resultImage.src = data.result_image;
                displayResults(data.detections, data.total_detections);
                uploadZone.style.display = 'none';
                previewContainer.style.display = 'block';
            } else {
                alert('Error: ' + (data.error || 'Gagal memproses gambar'));
            }
        } catch (error) {
            hideLoading();
            alert('Error: ' + error.message);
        }
    }

    // Display detection results
    function displayResults(detections, total) {
        if (detections.length === 0) {
            resultsContent.innerHTML = `
                <div class="no-detection">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                        <polyline points="22 4 12 14.01 9 11.01"/>
                    </svg>
                    <p>Tidak ada korosi terdeteksi pada gambar ini.</p>
                </div>`;
            return;
        }

        let html = '';
        detections.forEach((det, i) => {
            html += `
                <div class="result-item">
                    <div class="result-class">
                        <div class="result-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"/>
                                <line x1="12" y1="8" x2="12" y2="12"/>
                                <line x1="12" y1="16" x2="12.01" y2="16"/>
                            </svg>
                        </div>
                        <span class="result-name">${det.class}</span>
                    </div>
                    <span class="result-confidence">${det.confidence}%</span>
                </div>`;
        });

        const avgConf = detections.reduce((sum, d) => sum + d.confidence, 0) / detections.length;
        html += `
            <div class="summary-stats">
                <div class="summary-stat">
                    <div class="summary-stat-value">${total}</div>
                    <div class="summary-stat-label">Total Deteksi</div>
                </div>
                <div class="summary-stat">
                    <div class="summary-stat-value">${avgConf.toFixed(1)}%</div>
                    <div class="summary-stat-label">Rata-rata Kepercayaan</div>
                </div>
            </div>`;

        resultsContent.innerHTML = html;
    }

    // Reset upload
    resetBtn.addEventListener('click', () => {
        uploadZone.style.display = 'block';
        previewContainer.style.display = 'none';
        fileInput.value = '';
        resultsContent.innerHTML = '';
    });

    // Camera functions
    startCameraBtn.addEventListener('click', startCamera);
    stopCameraBtn.addEventListener('click', stopCamera);
    captureBtn.addEventListener('click', captureAndDetect);

    function startCamera() {
        cameraActive = true;
        cameraPlaceholder.style.display = 'none';
        cameraFeed.style.display = 'block';
        cameraFeed.src = '/video_feed';
        cameraOverlay.classList.add('active');

        startCameraBtn.style.display = 'none';
        stopCameraBtn.style.display = 'inline-flex';
        captureBtn.style.display = 'inline-flex';
    }

    function stopCamera() {
        cameraActive = false;
        cameraFeed.style.display = 'none';
        cameraFeed.src = '';
        cameraPlaceholder.style.display = 'flex';
        cameraOverlay.classList.remove('active');

        startCameraBtn.style.display = 'inline-flex';
        stopCameraBtn.style.display = 'none';
        captureBtn.style.display = 'none';
        realtimeResults.style.display = 'none';

        fetch('/stop_camera', { method: 'POST' });

        if (cameraInterval) {
            clearInterval(cameraInterval);
            cameraInterval = null;
        }
    }

    async function captureAndDetect() {
        try {
            showLoading();
            const response = await fetch('/camera_frame');
            const data = await response.json();
            hideLoading();

            if (data.success) {
                displayRealtimeResults(data.detections, data.total_detections);
            }
        } catch (error) {
            hideLoading();
            console.error('Error:', error);
        }
    }

    function displayRealtimeResults(detections, total) {
        realtimeResults.style.display = 'block';

        if (detections.length === 0) {
            realtimeResultsContent.innerHTML = `
                <div class="no-detection">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                        <polyline points="22 4 12 14.01 9 11.01"/>
                    </svg>
                    <p>Tidak ada korosi terdeteksi.</p>
                </div>`;
            return;
        }

        let html = '';
        detections.forEach(det => {
            html += `
                <div class="result-item">
                    <div class="result-class">
                        <div class="result-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"/>
                                <line x1="12" y1="8" x2="12" y2="12"/>
                                <line x1="12" y1="16" x2="12.01" y2="16"/>
                            </svg>
                        </div>
                        <span class="result-name">${det.class}</span>
                    </div>
                    <span class="result-confidence">${det.confidence}%</span>
                </div>`;
        });

        realtimeResultsContent.innerHTML = html;
    }

    // Loading functions
    function showLoading() {
        loadingOverlay.classList.add('active');
    }

    function hideLoading() {
        loadingOverlay.classList.remove('active');
    }
});
