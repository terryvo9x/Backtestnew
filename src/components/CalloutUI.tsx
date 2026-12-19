import React from 'react';

interface CalloutUIProps {
  text: string;
  x: number;
  y: number;
  visible: boolean;
}

export const CalloutUI: React.FC<CalloutUIProps> = ({ text, x, y, visible }) => {
  if (!visible) return null;

  return (
    <div 
      className="absolute z-50 pointer-events-none transition-all duration-200"
      style={{ 
        left: x, 
        top: y, 
        transform: 'translate(-100%, -50%) translateX(-15px)' 
      }}
    >
      <div className="relative bg-[#f0f3fa] text-[#131722] px-[16px] py-[10px] rounded-[10px] shadow-lg border-none min-w-[100px] max-w-[250px]">
        <span className="text-[13px] font-medium leading-relaxed whitespace-pre-wrap">
          {text}
        </span>
        
        {/* Pointer Triangle */}
        <div 
          className="absolute right-[-8px] top-1/2 -translate-y-1/2 w-0 h-0 border-t-[8px] border-t-transparent border-b-[8px] border-b-transparent border-l-[8px] border-l-[#f0f3fa]"
        />
      </div>
    </div>
  );
};
