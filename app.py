"""
Corrosion Detection Web Application
Flask backend for YOLOv11 corrosion detection
"""

from flask import Flask, render_template, request, jsonify, Response
from flask_cors import CORS
import cv2
import numpy as np
import base64
from ultralytics import YOLO
import os

app = Flask(__name__)
CORS(app)

# Load YOLOv11 model
MODEL_PATH = os.path.join(os.path.dirname(__file__), 'best (2).pt')
model = None

def load_model():
    global model
    if model is None:
        print(f"Loading model from {MODEL_PATH}...")
        model = YOLO(MODEL_PATH)
        print("Model loaded successfully!")
    return model

# Global camera variable
camera = None
current_camera_index = 1  # Default to index 1 (usually built-in camera when DroidCam is installed)

def get_available_cameras():
    """Find all available cameras"""
    available = []
    for i in range(5):  # Check first 5 indices
        cap = cv2.VideoCapture(i, cv2.CAP_DSHOW)  # Use DirectShow on Windows
        if cap.isOpened():
            ret, frame = cap.read()
            if ret:
                available.append({
                    'index': i,
                    'name': f'Camera {i}'
                })
            cap.release()
    return available

def get_camera():
    global camera, current_camera_index
    if camera is None:
        # Try DirectShow backend for Windows (better camera selection)
        camera = cv2.VideoCapture(current_camera_index, cv2.CAP_DSHOW)
        if not camera.isOpened():
            # Fallback to default
            camera = cv2.VideoCapture(current_camera_index)
        camera.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
        camera.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
    return camera

def release_camera():
    global camera
    if camera is not None:
        camera.release()
        camera = None

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/cameras', methods=['GET'])
def list_cameras():
    """List all available cameras"""
    cameras = get_available_cameras()
    return jsonify({'cameras': cameras, 'current': current_camera_index})

@app.route('/select_camera/<int:index>', methods=['POST'])
def select_camera(index):
    """Select a specific camera by index"""
    global current_camera_index
    release_camera()  # Release current camera
    current_camera_index = index
    return jsonify({'success': True, 'selected': index})

@app.route('/detect', methods=['POST'])
def detect():
    """Detect corrosion in uploaded image"""
    try:
        img = None
        
        # Check for file upload first
        if 'image' in request.files:
            file = request.files['image']
            file_bytes = file.read()
            nparr = np.frombuffer(file_bytes, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        else:
            # Try to get JSON data
            data = request.get_json(force=True, silent=True)
            if data and 'image_data' in data:
                # Decode base64 image
                image_data = data['image_data']
                if ',' in image_data:
                    image_data = image_data.split(',')[1]
                image_bytes = base64.b64decode(image_data)
                nparr = np.frombuffer(image_bytes, np.uint8)
                img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img is None:
            return jsonify({'error': 'No valid image provided'}), 400
        
        if img is None:
            return jsonify({'error': 'Invalid image'}), 400
        
        # Load model and run detection
        model = load_model()
        results = model(img, conf=0.25)
        
        # Process results
        detections = []
        annotated_img = img.copy()
        
        for result in results:
            boxes = result.boxes
            for box in boxes:
                # Get box coordinates
                x1, y1, x2, y2 = box.xyxy[0].cpu().numpy()
                confidence = float(box.conf[0].cpu().numpy())
                class_id = int(box.cls[0].cpu().numpy())
                class_name = result.names[class_id]
                
                detections.append({
                    'class': class_name,
                    'confidence': round(confidence * 100, 2),
                    'bbox': [int(x1), int(y1), int(x2), int(y2)]
                })
                
                # Draw bounding box
                color = (0, 0, 255)  # Red for corrosion
                cv2.rectangle(annotated_img, (int(x1), int(y1)), (int(x2), int(y2)), color, 3)
                
                # Draw label
                label = f'{class_name}: {confidence*100:.1f}%'
                label_size, _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.7, 2)
                cv2.rectangle(annotated_img, (int(x1), int(y1) - 30), 
                            (int(x1) + label_size[0] + 10, int(y1)), color, -1)
                cv2.putText(annotated_img, label, (int(x1) + 5, int(y1) - 8),
                           cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        
        # Encode result image to base64
        _, buffer = cv2.imencode('.jpg', annotated_img)
        result_image = base64.b64encode(buffer).decode('utf-8')
        
        return jsonify({
            'success': True,
            'detections': detections,
            'result_image': f'data:image/jpeg;base64,{result_image}',
            'total_detections': len(detections)
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

def generate_frames():
    """Generate frames for video streaming with detection"""
    model = load_model()
    cam = get_camera()
    
    while True:
        success, frame = cam.read()
        if not success:
            break
        
        # Run detection
        results = model(frame, conf=0.25, verbose=False)
        
        # Draw detections
        for result in results:
            boxes = result.boxes
            for box in boxes:
                x1, y1, x2, y2 = box.xyxy[0].cpu().numpy()
                confidence = float(box.conf[0].cpu().numpy())
                class_id = int(box.cls[0].cpu().numpy())
                class_name = result.names[class_id]
                
                # Draw bounding box
                color = (0, 0, 255)
                cv2.rectangle(frame, (int(x1), int(y1)), (int(x2), int(y2)), color, 3)
                
                # Draw label
                label = f'{class_name}: {confidence*100:.1f}%'
                label_size, _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.7, 2)
                cv2.rectangle(frame, (int(x1), int(y1) - 30), 
                            (int(x1) + label_size[0] + 10, int(y1)), color, -1)
                cv2.putText(frame, label, (int(x1) + 5, int(y1) - 8),
                           cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        
        # Encode frame
        ret, buffer = cv2.imencode('.jpg', frame)
        frame_bytes = buffer.tobytes()
        
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')

@app.route('/video_feed')
def video_feed():
    """Video streaming route"""
    return Response(generate_frames(),
                   mimetype='multipart/x-mixed-replace; boundary=frame')

@app.route('/stop_camera', methods=['POST'])
def stop_camera():
    """Stop the camera"""
    release_camera()
    return jsonify({'success': True})

@app.route('/camera_frame', methods=['GET'])
def camera_frame():
    """Get single frame from camera for detection"""
    try:
        cam = get_camera()
        success, frame = cam.read()
        
        if not success:
            return jsonify({'error': 'Failed to capture frame'}), 500
        
        # Run detection
        model = load_model()
        results = model(frame, conf=0.25, verbose=False)
        
        detections = []
        
        # Draw detections
        for result in results:
            boxes = result.boxes
            for box in boxes:
                x1, y1, x2, y2 = box.xyxy[0].cpu().numpy()
                confidence = float(box.conf[0].cpu().numpy())
                class_id = int(box.cls[0].cpu().numpy())
                class_name = result.names[class_id]
                
                detections.append({
                    'class': class_name,
                    'confidence': round(confidence * 100, 2),
                    'bbox': [int(x1), int(y1), int(x2), int(y2)]
                })
                
                # Draw bounding box
                color = (0, 0, 255)
                cv2.rectangle(frame, (int(x1), int(y1)), (int(x2), int(y2)), color, 3)
                
                # Draw label
                label = f'{class_name}: {confidence*100:.1f}%'
                label_size, _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.7, 2)
                cv2.rectangle(frame, (int(x1), int(y1) - 30), 
                            (int(x1) + label_size[0] + 10, int(y1)), color, -1)
                cv2.putText(frame, label, (int(x1) + 5, int(y1) - 8),
                           cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        
        # Encode result image
        _, buffer = cv2.imencode('.jpg', frame)
        result_image = base64.b64encode(buffer).decode('utf-8')
        
        return jsonify({
            'success': True,
            'detections': detections,
            'result_image': f'data:image/jpeg;base64,{result_image}',
            'total_detections': len(detections)
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    # Preload model
    load_model()
    app.run(debug=True, use_reloader=False, host='0.0.0.0', port=5000, threaded=True)
