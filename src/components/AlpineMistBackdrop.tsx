import React from "react";

export function AlpineMistBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Base cool alpine mist gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(155deg, #d7e2db 0%, #e7ece9 44%, #d3dfe4 100%)",
        }}
      />

      {/* Organic morning fog & mountain depth layers (natural pine, slate, subtle sunrise ember) */}
      <div
        className="absolute -left-24 -top-28 h-[34rem] w-[34rem] rounded-full blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(36, 74, 54, 0.24) 0%, rgba(36, 74, 54, 0) 72%)",
        }}
      />
      <div
        className="absolute -right-24 top-12 h-[30rem] w-[30rem] rounded-full blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(200, 55, 0, 0.14) 0%, rgba(200, 55, 0, 0) 70%)",
        }}
      />
      <div
        className="absolute bottom-[-8rem] left-1/4 h-[32rem] w-[36rem] rounded-full blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(46, 79, 94, 0.2) 0%, rgba(46, 79, 94, 0) 72%)",
        }}
      />

      {/* Bespoke topographic ridge silhouette (refracts softly behind glass panels) */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full opacity-[0.14]"
        fill="none"
      >
        <path
          d="M-60 660 C 160 580, 290 420, 470 460 C 640 498, 760 280, 960 320 C 1150 358, 1280 220, 1500 290"
          stroke="#1D3D2C"
          strokeWidth="2"
        />
        <path
          d="M-60 730 C 180 650, 340 500, 520 535 C 710 572, 830 370, 1020 405 C 1200 438, 1320 310, 1500 375"
          stroke="#1D3D2C"
          strokeWidth="1.5"
        />
        <path
          d="M-60 805 C 210 735, 390 595, 580 620 C 770 645, 890 465, 1090 495 C 1250 520, 1360 410, 1500 460"
          stroke="#2F4D5D"
          strokeWidth="1.5"
        />
        <circle cx="1115" cy="190" r="52" fill="#C83700" fillOpacity="0.16" />
        <path
          d="M-40 900 L-40 690 L220 530 L420 630 L740 400 L1010 545 L1250 385 L1500 520 L1500 900 Z"
          fill="#244A36"
          fillOpacity="0.12"
        />
      </svg>
    </div>
  );
}
