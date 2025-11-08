import React, { useRef, useState, useCallback } from 'react';
import { Stage, Layer, Line } from 'react-konva';
import type Konva from 'konva';

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  id: string;
  points: number[];
  color: string;
  width: number;
  playerId?: string;
  playerName?: string;
}

interface DrawingCanvasProps {
  width?: number;
  height?: number;
  isDrawer: boolean;
  onStrokeBatch?: (points: Point[]) => void;
  onClear?: () => void;
  remoteStrokes?: Stroke[];
  currentColor?: string;
  currentWidth?: number;
}

export const DrawingCanvas: React.FC<DrawingCanvasProps> = ({
  width = 800,
  height = 600,
  isDrawer,
  onStrokeBatch,
  onClear,
  remoteStrokes = [],
  currentColor = '#000000',
  currentWidth = 3,
}) => {
  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
  const [localStrokes, setLocalStrokes] = useState<Stroke[]>([]);
  const [currentStroke, setCurrentStroke] = useState<number[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [strokeBuffer, setStrokeBuffer] = useState<Point[]>([]);
  
  const stageRef = useRef<Konva.Stage>(null);
  const batchTimerRef = useRef<number | null>(null);

  // Batch stroke points for WebSocket transmission
  const flushStrokeBatch = useCallback(() => {
    if (strokeBuffer.length > 0 && onStrokeBatch) {
      onStrokeBatch([...strokeBuffer]);
      setStrokeBuffer([]);
    }
    batchTimerRef.current = null;
  }, [strokeBuffer, onStrokeBatch]);

  // Schedule batch flush every 30ms (smoother than 50ms)
  const scheduleBatchFlush = useCallback(() => {
    if (!batchTimerRef.current) {
      batchTimerRef.current = window.setTimeout(flushStrokeBatch, 30);
    }
  }, [flushStrokeBatch]);

  // Handle drawing start
  const handleMouseDown = useCallback((e: any) => {
    if (!isDrawer) return;

    const stage = e.target.getStage();
    const pointerPos = stage.getPointerPosition();
    if (!pointerPos) return;

    setIsDrawing(true);
    const newStroke = [Math.floor(pointerPos.x), Math.floor(pointerPos.y)];
    setCurrentStroke(newStroke);
    
    // Add to buffer
    setStrokeBuffer([{ x: Math.floor(pointerPos.x), y: Math.floor(pointerPos.y) }]);
    scheduleBatchFlush();
  }, [isDrawer, scheduleBatchFlush]);

  // Handle drawing
  const handleMouseMove = useCallback((e: any) => {
    if (!isDrawing || !isDrawer) return;

    const stage = e.target.getStage();
    const pointerPos = stage.getPointerPosition();
    if (!pointerPos) return;

    const newX = Math.floor(pointerPos.x);
    const newY = Math.floor(pointerPos.y);

    // Update current stroke
    setCurrentStroke(prev => [...prev, newX, newY]);
    
    // Add to buffer
    setStrokeBuffer(prev => [...prev, { x: newX, y: newY }]);
    scheduleBatchFlush();
  }, [isDrawing, isDrawer, scheduleBatchFlush]);

  // Handle drawing end
  const handleMouseUp = useCallback(() => {
    if (!isDrawing || !isDrawer) return;

    // Flush remaining buffer
    if (batchTimerRef.current) {
      clearTimeout(batchTimerRef.current);
      flushStrokeBatch();
    }

    // Save the stroke
    if (currentStroke.length > 0) {
      const newStroke: Stroke = {
        id: Date.now().toString() + Math.random(),
        points: currentStroke,
        color: tool === 'eraser' ? '#FFFFFF' : currentColor,
        width: tool === 'eraser' ? currentWidth * 3 : currentWidth,
      };
      setLocalStrokes(prev => [...prev, newStroke]);
    }

    setIsDrawing(false);
    setCurrentStroke([]);
    setStrokeBuffer([]);
  }, [isDrawing, isDrawer, currentStroke, currentColor, currentWidth, tool, flushStrokeBatch]);

  // Clear canvas
  const handleClear = useCallback(() => {
    setLocalStrokes([]);
    if (onClear) {
      onClear();
    }
  }, [onClear]);

  // Combine local and remote strokes
  const allStrokes = [...localStrokes, ...remoteStrokes];

  return (
    <div className="space-y-4">
      {/* Drawing Tools */}
      {isDrawer && (
        <div className="flex gap-3 items-center p-4 bg-white rounded-lg shadow-md">
          <div className="flex gap-2">
            <button
              onClick={() => setTool('pen')}
              className={`px-4 py-2 rounded-lg font-medium transition-all ${
                tool === 'pen'
                  ? 'bg-primary-500 text-white shadow-md'
                  : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
              }`}
            >
              ✏️ Pen
            </button>
            <button
              onClick={() => setTool('eraser')}
              className={`px-4 py-2 rounded-lg font-medium transition-all ${
                tool === 'eraser'
                  ? 'bg-primary-500 text-white shadow-md'
                  : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
              }`}
            >
              🧹 Eraser
            </button>
          </div>
          
          <div className="h-8 w-px bg-gray-300"></div>
          
          <button
            onClick={handleClear}
            className="px-4 py-2 rounded-lg font-medium bg-red-500 hover:bg-red-600 text-white transition-all"
          >
            🗑️ Clear
          </button>
          
          <div className="ml-auto text-sm text-gray-600">
            Draw the word on the canvas!
          </div>
        </div>
      )}

      {/* Canvas */}
      <div className="bg-white rounded-lg shadow-lg p-4">
        <div 
          className="border-4 border-gray-300 rounded-lg overflow-hidden bg-white"
          style={{ 
            width: width,
            height: height,
            cursor: isDrawer ? 'crosshair' : 'not-allowed',
            touchAction: 'none'
          }}
        >
          <Stage
            ref={stageRef}
            width={width}
            height={height}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onTouchStart={handleMouseDown}
            onTouchMove={handleMouseMove}
            onTouchEnd={handleMouseUp}
          >
            <Layer>
              {/* Render all completed strokes */}
              {allStrokes.map((stroke) => (
                <Line
                  key={stroke.id}
                  points={stroke.points}
                  stroke={stroke.color}
                  strokeWidth={stroke.width}
                  lineCap="round"
                  lineJoin="round"
                  tension={0.5}
                  globalCompositeOperation={
                    stroke.color === '#FFFFFF' ? 'destination-out' : 'source-over'
                  }
                />
              ))}
              
              {/* Render current stroke being drawn */}
              {isDrawing && currentStroke.length > 0 && (
                <Line
                  points={currentStroke}
                  stroke={tool === 'eraser' ? '#FFFFFF' : currentColor}
                  strokeWidth={tool === 'eraser' ? currentWidth * 3 : currentWidth}
                  lineCap="round"
                  lineJoin="round"
                  tension={0.5}
                  globalCompositeOperation={
                    tool === 'eraser' ? 'destination-out' : 'source-over'
                  }
                />
              )}
            </Layer>
          </Stage>
        </div>
        
        {!isDrawer && (
          <div className="text-center mt-3 text-gray-600 font-medium">
            Watch the drawer create their masterpiece! 🎨
          </div>
        )}
      </div>
    </div>
  );
};

