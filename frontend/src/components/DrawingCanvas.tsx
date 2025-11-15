import React, { useRef, useState, useCallback } from 'react';
import { Stage, Layer, Line, Rect, Circle, Arrow } from 'react-konva';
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

interface Shape {
  id: string;
  type: 'rectangle' | 'circle' | 'arrow' | 'line';
  x: number;
  y: number;
  width?: number;
  height?: number;
  radius?: number;
  points?: number[];
  stroke: string;
  strokeWidth: number;
  fill?: string;
  fillStyle?: 'solid' | 'hachure' | 'cross-hatch';
}

type Tool = 'pen' | 'eraser' | 'rectangle' | 'circle' | 'arrow' | 'line' | 'text';
type FillStyle = 'none' | 'solid' | 'hachure' | 'cross-hatch';

interface DrawingCanvasProps {
  width?: number;
  height?: number;
  isDrawer: boolean;
  onStrokeBatch?: (points: Point[]) => void;
  onShapeAdd?: (shape: Shape) => void;
  onClear?: () => void;
  remoteStrokes?: Stroke[];
  remoteShapes?: Shape[];
  currentColor?: string;
  currentWidth?: number;
}

export const DrawingCanvas: React.FC<DrawingCanvasProps> = ({
  width = 800,
  height = 600,
  isDrawer,
  onStrokeBatch,
  onShapeAdd,
  onClear,
  remoteStrokes = [],
  remoteShapes = [],
}) => {
  const [tool, setTool] = useState<Tool>('pen');
  const [strokeColor, setStrokeColor] = useState('#000000');
  const [fillColor, setFillColor] = useState('#e03131');
  const [fillStyle, setFillStyle] = useState<FillStyle>('none');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [localStrokes, setLocalStrokes] = useState<Stroke[]>([]);
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [currentStroke, setCurrentStroke] = useState<number[]>([]);
  const [currentShape, setCurrentShape] = useState<Shape | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [strokeBuffer, setStrokeBuffer] = useState<Point[]>([]);
  const [startPos, setStartPos] = useState<Point | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width, height });
  
  const stageRef = useRef<Konva.Stage>(null);
  const batchTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Responsive canvas sizing
  React.useEffect(() => {
    const updateCanvasSize = () => {
      if (containerRef.current) {
        const containerWidth = containerRef.current.clientWidth;
        // Mobile: use full width, Desktop: use provided width
        const isMobile = window.innerWidth < 768;
        if (isMobile) {
          const newWidth = Math.min(containerWidth - 32, window.innerWidth - 48);
          const newHeight = Math.min(450, window.innerHeight * 0.5);
          setCanvasSize({ width: newWidth, height: newHeight });
        } else {
          setCanvasSize({ width, height });
        }
      }
    };

    updateCanvasSize();
    window.addEventListener('resize', updateCanvasSize);
    return () => window.removeEventListener('resize', updateCanvasSize);
  }, [width, height]);

  // Predefined colors (Excalidraw-style palette)
  const colors = [
    '#000000', '#e03131', '#2f9e44', '#1971c2', '#f59f00',
    '#e64980', '#be4bdb', '#0c8599', '#364fc7', '#5f3dc4'
  ];

  const widths = [1, 2, 3, 5, 8];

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

    const x = Math.floor(pointerPos.x);
    const y = Math.floor(pointerPos.y);

    setIsDrawing(true);
    setStartPos({ x, y });

    if (tool === 'pen' || tool === 'eraser') {
      const newStroke = [x, y];
      setCurrentStroke(newStroke);
      setStrokeBuffer([{ x, y }]);
      scheduleBatchFlush();
    } else if (['rectangle', 'circle', 'arrow', 'line'].includes(tool)) {
      // Start drawing shape
      const newShape: Shape = {
        id: Date.now().toString() + Math.random(),
        type: tool as any,
        x,
        y,
        width: 0,
        height: 0,
        radius: 0,
        points: [x, y, x, y],
        stroke: strokeColor,
        strokeWidth,
        fill: fillStyle !== 'none' ? fillColor : undefined,
        fillStyle: fillStyle !== 'none' ? fillStyle : undefined,
      };
      setCurrentShape(newShape);
    }
  }, [isDrawer, tool, strokeColor, strokeWidth, fillColor, fillStyle, scheduleBatchFlush]);

  // Handle drawing
  const handleMouseMove = useCallback((e: any) => {
    if (!isDrawing || !isDrawer) return;

    const stage = e.target.getStage();
    const pointerPos = stage.getPointerPosition();
    if (!pointerPos) return;

    const newX = Math.floor(pointerPos.x);
    const newY = Math.floor(pointerPos.y);

    if (tool === 'pen' || tool === 'eraser') {
      // Update current stroke
      setCurrentStroke(prev => [...prev, newX, newY]);
      setStrokeBuffer(prev => [...prev, { x: newX, y: newY }]);
      scheduleBatchFlush();
    } else if (currentShape && startPos) {
      // Update shape dimensions
      const width = newX - startPos.x;
      const height = newY - startPos.y;
      
      setCurrentShape({
        ...currentShape,
        width,
        height,
        radius: Math.sqrt(width * width + height * height) / 2,
        points: [startPos.x, startPos.y, newX, newY],
      });
    }
  }, [isDrawing, isDrawer, tool, currentShape, startPos, scheduleBatchFlush]);

  // Handle drawing end
  const handleMouseUp = useCallback(() => {
    if (!isDrawing || !isDrawer) return;

    if (tool === 'pen' || tool === 'eraser') {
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
          color: tool === 'eraser' ? '#FFFFFF' : strokeColor,
          width: tool === 'eraser' ? strokeWidth * 3 : strokeWidth,
        };
        setLocalStrokes(prev => [...prev, newStroke]);
      }
    } else if (currentShape) {
      // Save the shape locally
      setShapes(prev => [...prev, currentShape]);
      
      // Send shape to other players
      if (onShapeAdd) {
        onShapeAdd(currentShape);
      }
      
      setCurrentShape(null);
    }

    setIsDrawing(false);
    setCurrentStroke([]);
    setStrokeBuffer([]);
    setStartPos(null);
  }, [isDrawing, isDrawer, currentStroke, currentShape, strokeColor, strokeWidth, tool, flushStrokeBatch, onShapeAdd]);

  // Clear canvas
  const handleClear = useCallback(() => {
    setLocalStrokes([]);
    setShapes([]);
    if (onClear) {
      onClear();
    }
  }, [onClear]);

  // Combine local and remote strokes and shapes
  const allStrokes = [...localStrokes, ...remoteStrokes];
  const allShapes = [...shapes, ...remoteShapes];

  return (
    <div className="space-y-2" ref={containerRef}>
      {/* Mobile-Optimized Toolbar */}
      {isDrawer && (
        <div className="bg-white rounded-lg shadow-lg p-2 md:p-3">
          {/* Tools Row - Scrollable on mobile */}
          <div className="flex gap-1 md:gap-2 items-center mb-2 md:mb-3 pb-2 md:pb-3 border-b border-gray-200 overflow-x-auto">
            <button
              onClick={() => setTool('pen')}
              className={`px-2 md:px-4 py-2 md:py-3 rounded-lg font-semibold transition-all flex items-center gap-1 md:gap-2 flex-shrink-0 touch-manipulation ${
                tool === 'pen' ? 'bg-primary-500 text-white shadow-lg' : 'bg-gray-100 active:bg-gray-200'
              }`}
              title="Pen (Freehand)"
            >
              <span className="text-lg md:text-xl">✏️</span>
              <span className="text-xs md:text-sm hidden sm:inline">Pen</span>
            </button>
            <button
              onClick={() => setTool('rectangle')}
              className={`px-2 md:px-4 py-2 md:py-3 rounded-lg font-semibold transition-all flex items-center gap-1 md:gap-2 flex-shrink-0 touch-manipulation ${
                tool === 'rectangle' ? 'bg-primary-500 text-white shadow-lg' : 'bg-gray-100 active:bg-gray-200'
              }`}
              title="Rectangle"
            >
              <span className="text-lg md:text-xl">⬜</span>
              <span className="text-xs md:text-sm hidden sm:inline">Box</span>
            </button>
            <button
              onClick={() => setTool('circle')}
              className={`px-2 md:px-4 py-2 md:py-3 rounded-lg font-semibold transition-all flex items-center gap-1 md:gap-2 flex-shrink-0 touch-manipulation ${
                tool === 'circle' ? 'bg-primary-500 text-white shadow-lg' : 'bg-gray-100 active:bg-gray-200'
              }`}
              title="Circle"
            >
              <span className="text-lg md:text-xl">⭕</span>
              <span className="text-xs md:text-sm hidden sm:inline">Circle</span>
            </button>
            <button
              onClick={() => setTool('arrow')}
              className={`px-2 md:px-4 py-2 md:py-3 rounded-lg font-semibold transition-all flex items-center gap-1 md:gap-2 flex-shrink-0 touch-manipulation ${
                tool === 'arrow' ? 'bg-primary-500 text-white shadow-lg' : 'bg-gray-100 active:bg-gray-200'
              }`}
              title="Arrow"
            >
              <span className="text-lg md:text-xl">➡️</span>
              <span className="text-xs md:text-sm hidden sm:inline">Arrow</span>
            </button>
            <button
              onClick={() => setTool('line')}
              className={`px-2 md:px-4 py-2 md:py-3 rounded-lg font-semibold transition-all flex items-center gap-1 md:gap-2 flex-shrink-0 touch-manipulation ${
                tool === 'line' ? 'bg-primary-500 text-white shadow-lg' : 'bg-gray-100 active:bg-gray-200'
              }`}
              title="Line"
            >
              <span className="text-lg md:text-xl">📏</span>
              <span className="text-xs md:text-sm hidden sm:inline">Line</span>
            </button>
            <button
              onClick={() => setTool('eraser')}
              className={`px-2 md:px-4 py-2 md:py-3 rounded-lg font-semibold transition-all flex items-center gap-1 md:gap-2 flex-shrink-0 touch-manipulation ${
                tool === 'eraser' ? 'bg-primary-500 text-white shadow-lg' : 'bg-gray-100 active:bg-gray-200'
              }`}
              title="Eraser"
            >
              <span className="text-lg md:text-xl">🧹</span>
              <span className="text-xs md:text-sm hidden sm:inline">Erase</span>
            </button>
            
            <div className="w-px h-8 md:h-10 bg-gray-300 mx-1 md:mx-2"></div>
            
            <button
              onClick={handleClear}
              className="px-2 md:px-4 py-2 md:py-3 rounded-lg font-semibold bg-red-100 active:bg-red-200 text-red-700 transition-all flex items-center gap-1 md:gap-2 flex-shrink-0 touch-manipulation"
              title="Clear All"
            >
              <span className="text-lg md:text-xl">🗑️</span>
              <span className="text-xs md:text-sm hidden sm:inline">Clear</span>
            </button>
          </div>

          {/* Colors & Stroke Width Row - Compact on mobile */}
          <div className="flex gap-2 md:gap-4 items-center flex-wrap">
            {/* Stroke Color */}
            <div className="flex items-center gap-1 md:gap-2">
              <span className="text-xs font-medium text-gray-600 hidden sm:inline">Stroke:</span>
              <div className="flex gap-1 overflow-x-auto">
                {colors.map((color) => (
                  <button
                    key={color}
                    onClick={() => setStrokeColor(color)}
                    className={`w-7 h-7 md:w-8 md:h-8 rounded border-2 transition-all flex-shrink-0 touch-manipulation ${
                      strokeColor === color ? 'border-primary-500 scale-110' : 'border-gray-300'
                    }`}
                    style={{ backgroundColor: color }}
                    title={color}
                  />
                ))}
              </div>
            </div>

            {/* Stroke Width */}
            <div className="flex items-center gap-1 md:gap-2">
              <span className="text-xs font-medium text-gray-600 hidden sm:inline">Width:</span>
              <div className="flex gap-1">
                {widths.map((w) => (
                  <button
                    key={w}
                    onClick={() => setStrokeWidth(w)}
                    className={`w-7 h-7 md:w-8 md:h-8 rounded border flex items-center justify-center transition-all touch-manipulation ${
                      strokeWidth === w ? 'border-primary-500 bg-primary-50' : 'border-gray-300 active:bg-gray-50'
                    }`}
                    title={`${w}px`}
                  >
                    <div
                      className="rounded-full bg-gray-800"
                      style={{ width: `${w * 2}px`, height: `${w * 2}px` }}
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Fill Style - Hidden on mobile unless needed */}
            {['rectangle', 'circle'].includes(tool) && (
              <>
                <div className="w-px h-8 bg-gray-300 hidden md:block"></div>
                <div className="flex items-center gap-2 w-full md:w-auto">
                  <span className="text-xs font-medium text-gray-600">Fill:</span>
                  <select
                    value={fillStyle}
                    onChange={(e) => setFillStyle(e.target.value as FillStyle)}
                    className="text-xs border border-gray-300 rounded px-2 py-1 touch-manipulation"
                  >
                    <option value="none">None</option>
                    <option value="solid">Solid</option>
                    <option value="hachure">Hachure</option>
                    <option value="cross-hatch">Cross-hatch</option>
                  </select>
                  {fillStyle !== 'none' && (
                    <div className="flex gap-1">
                      {colors.slice(1, 6).map((color) => (
                        <button
                          key={color}
                          onClick={() => setFillColor(color)}
                          className={`w-7 h-7 rounded border-2 transition-all touch-manipulation ${
                            fillColor === color ? 'border-primary-500 scale-110' : 'border-gray-300'
                          }`}
                          style={{ backgroundColor: color }}
                          title={color}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Canvas - Responsive */}
      <div className="bg-white rounded-lg shadow-lg p-2 md:p-4">
        <div 
          className="border-2 md:border-4 border-gray-300 rounded-lg overflow-hidden bg-white mx-auto"
          style={{ 
            width: canvasSize.width,
            height: canvasSize.height,
            cursor: isDrawer ? 'crosshair' : 'not-allowed',
            touchAction: 'none',
            maxWidth: '100%'
          }}
        >
          <Stage
            ref={stageRef}
            width={canvasSize.width}
            height={canvasSize.height}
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
              
              {/* Render all shapes (local and remote) */}
              {allShapes.map((shape) => {
                if (shape.type === 'rectangle') {
                  return (
                    <Rect
                      key={shape.id}
                      x={shape.x}
                      y={shape.y}
                      width={shape.width || 0}
                      height={shape.height || 0}
                      stroke={shape.stroke}
                      strokeWidth={shape.strokeWidth}
                      fill={shape.fill}
                    />
                  );
                } else if (shape.type === 'circle') {
                  return (
                    <Circle
                      key={shape.id}
                      x={shape.x + (shape.width || 0) / 2}
                      y={shape.y + (shape.height || 0) / 2}
                      radius={Math.abs(shape.radius || 0)}
                      stroke={shape.stroke}
                      strokeWidth={shape.strokeWidth}
                      fill={shape.fill}
                    />
                  );
                } else if (shape.type === 'arrow') {
                  return (
                    <Arrow
                      key={shape.id}
                      points={shape.points || []}
                      stroke={shape.stroke}
                      strokeWidth={shape.strokeWidth}
                      fill={shape.stroke}
                      pointerLength={10}
                      pointerWidth={10}
                    />
                  );
                } else if (shape.type === 'line') {
                  return (
                    <Line
                      key={shape.id}
                      points={shape.points || []}
                      stroke={shape.stroke}
                      strokeWidth={shape.strokeWidth}
                      lineCap="round"
                    />
                  );
                }
                return null;
              })}

              {/* Render current shape being drawn */}
              {isDrawing && currentShape && (
                <>
                  {currentShape.type === 'rectangle' && (
                    <Rect
                      x={currentShape.x}
                      y={currentShape.y}
                      width={currentShape.width || 0}
                      height={currentShape.height || 0}
                      stroke={currentShape.stroke}
                      strokeWidth={currentShape.strokeWidth}
                      fill={currentShape.fill}
                      dash={[5, 5]}
                    />
                  )}
                  {currentShape.type === 'circle' && (
                    <Circle
                      x={currentShape.x + (currentShape.width || 0) / 2}
                      y={currentShape.y + (currentShape.height || 0) / 2}
                      radius={Math.abs(currentShape.radius || 0)}
                      stroke={currentShape.stroke}
                      strokeWidth={currentShape.strokeWidth}
                      fill={currentShape.fill}
                      dash={[5, 5]}
                    />
                  )}
                  {currentShape.type === 'arrow' && (
                    <Arrow
                      points={currentShape.points || []}
                      stroke={currentShape.stroke}
                      strokeWidth={currentShape.strokeWidth}
                      fill={currentShape.stroke}
                      pointerLength={10}
                      pointerWidth={10}
                      dash={[5, 5]}
                    />
                  )}
                  {currentShape.type === 'line' && (
                    <Line
                      points={currentShape.points || []}
                      stroke={currentShape.stroke}
                      strokeWidth={currentShape.strokeWidth}
                      lineCap="round"
                      dash={[5, 5]}
                    />
                  )}
                </>
              )}
              
              {/* Render current stroke being drawn */}
              {isDrawing && currentStroke.length > 0 && (tool === 'pen' || tool === 'eraser') && (
                <Line
                  points={currentStroke}
                  stroke={tool === 'eraser' ? '#FFFFFF' : strokeColor}
                  strokeWidth={tool === 'eraser' ? strokeWidth * 3 : strokeWidth}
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

