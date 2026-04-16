import type { Metadata } from "next";
import "./globals.css";
// import { Geist, Geist_Mono } from "next/font/google";

// const geistSans = Geist({
//   variable: "--font-geist-sans",
//   subsets: ["latin"],
// });

// const geistMono = Geist_Mono({
//   variable: "--font-geist-mono",
//   subsets: ["latin"],
// });

export const metadata: Metadata = {
	title: "TaskFlow — Автоматизация внутренних задач",
	description:
		"Ставьте, распределяйте и контролируйте внутренние задачи сотрудников в едином пространстве.",
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html
			lang="ru"
			suppressHydrationWarning
			className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
		>
			<head>
				{/* Инициализация темы до первого рендера — убирает мигание */}
				<script
					dangerouslySetInnerHTML={{
						__html: `
          try {
            var t = localStorage.getItem('tf-theme');
            if (t) document.documentElement.setAttribute('data-theme', t);
          } catch(e) {}
        `,
					}}
				/>
			</head>
			<body className="min-h-full flex flex-col">{children}</body>
		</html>
	);
}
