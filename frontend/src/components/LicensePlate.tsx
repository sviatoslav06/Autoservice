import React from 'react';

/** У сервісі авто впізнають за номером, тому він помітніший за все інше в рядку. */
export const LicensePlate: React.FC<{ value: string; size?: 'sm' | 'lg' }> = ({ value, size = 'sm' }) => (
  <span
    className={`inline-flex w-fit shrink-0 items-stretch overflow-hidden rounded border border-gray-900 bg-white font-semibold leading-none text-gray-900 ${
      size === 'lg' ? 'text-lg' : 'text-sm'
    }`}
  >
    <span aria-hidden="true" className="flex w-2 flex-col">
      <span className="flex-1 bg-[#0057b7]" />
      <span className="flex-1 bg-[#ffd700]" />
    </span>
    <span className={`whitespace-nowrap tabular-nums ${size === 'lg' ? 'px-2.5 py-1.5' : 'px-2 py-1'}`}>
      {value}
    </span>
  </span>
);
