import React from "react";

interface IconProps {
  className?: string;
}

export function CheckIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className={className}
    >
      <path
        d="M4.5 10.5L8.2 14.2L15.5 6.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function AlertIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className={className}
    >
      <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M10 6V10.5M10 13.75V14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PlusIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className={className}
    >
      <path
        d="M10 4.5V15.5M4.5 10H15.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function MinusIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className={className}
    >
      <path
        d="M4.5 10H15.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function UploadIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
    >
      <path
        d="M12 15V4M12 4L7.5 8.5M12 4L16.5 8.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="square"
      />
      <path
        d="M4 15.5V19H20V15.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function CopyIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className={className}
    >
      <rect
        x="7"
        y="7"
        width="9"
        height="10"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M4 13V4.5C4 3.67 4.67 3 5.5 3H13"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function CloseIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className={className}
    >
      <path
        d="M5 5L15 15M15 5L5 15"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function MenuIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className={className}
    >
      <path
        d="M3 5.5H17M3 10H17M3 14.5H17"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function EyeIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className={className}
    >
      <path
        d="M2.2 10C3.9 6.6 6.7 5 10 5C13.3 5 16.1 6.6 17.8 10C16.1 13.4 13.3 15 10 15C6.7 15 3.9 13.4 2.2 10Z"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <circle cx="10" cy="10" r="2.25" stroke="currentColor" strokeWidth="1.65" />
    </svg>
  );
}

export function DownloadIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className={className}
    >
      <path
        d="M10 3.5V12.5M10 12.5L6.5 9M10 12.5L13.5 9"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="square"
      />
      <path
        d="M4 15.5H16"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function WhatsAppIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className={className}
    >
      <path
        d="M10 2.5C5.86 2.5 2.5 5.75 2.5 9.75C2.5 11.2 2.94 12.55 3.7 13.68L2.75 17.25L6.45 16.32C7.52 16.95 8.72 17.3 10 17.3C14.14 17.3 17.5 14.05 17.5 10.05C17.5 6.05 14.14 2.5 10 2.5Z"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path
        d="M7.6 7.5C7.9 7.5 8.2 7.8 8.45 8.35L8.75 9.05C8.85 9.28 8.8 9.5 8.62 9.68L8.25 10.05C8.75 10.95 9.45 11.6 10.35 12.05L10.72 11.68C10.9 11.5 11.12 11.45 11.35 11.55L12.05 11.85C12.6 12.1 12.9 12.4 12.9 12.7C12.9 13.25 12.3 13.75 11.6 13.75C9.5 13.75 6.65 10.9 6.65 8.8C6.65 8.1 7.15 7.5 7.6 7.5Z"
        fill="currentColor"
      />
    </svg>
  );
}
