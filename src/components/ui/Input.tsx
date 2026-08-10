import type { InputHTMLAttributes, TextareaHTMLAttributes, SelectHTMLAttributes, ReactNode } from 'react';

export function Input({ label, className = '', ...props }: { label?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      {label && <label className="text-sm font-medium text-gray-700 mb-1.5 block">{label}{props.required && <span className="text-red-500"> *</span>}</label>}
      <input
        className={`w-full h-11 px-3.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${className}`}
        {...props}
      />
    </div>
  );
}

export function Textarea({ label, className = '', ...props }: { label?: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <div>
      {label && <label className="text-sm font-medium text-gray-700 mb-1.5 block">{label}{props.required && <span className="text-red-500"> *</span>}</label>}
      <textarea
        className={`w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${className}`}
        {...props}
      />
    </div>
  );
}

export function Select({ label, className = '', children, ...props }: { label?: string } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div>
      {label && <label className="text-sm font-medium text-gray-700 mb-1.5 block">{label}{props.required && <span className="text-red-500"> *</span>}</label>}
      <select
        className={`w-full h-11 px-3.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${className}`}
        {...props}
      >
        {children}
      </select>
    </div>
  );
}
