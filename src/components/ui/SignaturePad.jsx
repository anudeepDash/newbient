import React, { useRef, useState, useEffect } from 'react';
import Eraser from 'lucide-react/dist/esm/icons/eraser';
import Check from 'lucide-react/dist/esm/icons/check';
import Undo from 'lucide-react/dist/esm/icons/undo';

const SignaturePad = ({ onSave, onClear }) => {
    const canvasRef = useRef(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [hasContent, setHasContent] = useState(false);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
    }, []);

    const startDrawing = (e) => {
        setIsDrawing(true);
        const { offsetX, offsetY } = getCoordinates(e);
        const ctx = canvasRef.current.getContext('2d');
        ctx.beginPath();
        ctx.moveTo(offsetX, offsetY);
    };

    const draw = (e) => {
        if (!isDrawing) return;
        const { offsetX, offsetY } = getCoordinates(e);
        const ctx = canvasRef.current.getContext('2d');
        ctx.lineTo(offsetX, offsetY);
        ctx.stroke();
        setHasContent(true);
    };

    const stopDrawing = () => {
        setIsDrawing(false);
        save();
    };

    const getCoordinates = (e) => {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        if (e.touches && e.touches[0]) {
            return {
                offsetX: e.touches[0].clientX - rect.left,
                offsetY: e.touches[0].clientY - rect.top
            };
        }
        return {
            offsetX: e.nativeEvent.offsetX,
            offsetY: e.nativeEvent.offsetY
        };
    };

    const clear = () => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setHasContent(false);
        if (onClear) onClear();
    };

    const save = () => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        
        // Only save if it's not empty
        const pixelData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const isEmpty = !pixelData.some(channel => channel !== 0);
        
        if (isEmpty) {
            if (onClear) onClear();
            return;
        }

        const dataURL = canvas.toDataURL('image/png');
        onSave(dataURL);
    };

    return (
        <div className="space-y-4">
            <div className="relative bg-black/5 dark:bg-white/5 border-2 border-black/10 dark:border-white/10 hover:border-emerald-500/40 rounded-2xl overflow-hidden shadow-inner cursor-crosshair transition-all">
                <canvas
                    ref={canvasRef}
                    width={500}
                    height={200}
                    className="w-full h-[160px] sm:h-[200px] touch-none dark:invert"
                    onMouseDown={startDrawing}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    onTouchStart={startDrawing}
                    onTouchMove={draw}
                    onTouchEnd={stopDrawing}
                />
                {!hasContent && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <p className="text-[14px] font-semibold text-gray-400 dark:text-gray-500">Sign here with your finger or mouse</p>
                    </div>
                )}
            </div>
            
            <div className="flex gap-3">
                <button 
                    onClick={clear}
                    className="w-full h-10 sm:h-12 bg-gray-100 dark:bg-zinc-900 text-gray-900 dark:text-white rounded-xl flex items-center justify-center gap-2 text-[13px] font-semibold hover:bg-zinc-800 transition-all"
                >
                    <Eraser size={14} /> Clear Drawing
                </button>
            </div>
        </div>
    );
};

export default SignaturePad;
