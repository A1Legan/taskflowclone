import { NextRequest, NextResponse } from "next/server";
import { getUserByEmail, verifyPassword } from "@/server/db/database";
import { setSessionCookie } from "@/server/auth/session";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email и пароль обязательны" },
        { status: 400 }
      );
    }

    const user = getUserByEmail(email);
    if (!user || !user.passwordHash) {
      return NextResponse.json(
        { error: "Неверный email или пароль" },
        { status: 401 }
      );
    }

    const valid = verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Неверный email или пароль" },
        { status: 401 }
      );
    }

    const response = NextResponse.json(
      { success: true, userId: user.id },
      { status: 200 }
    );

    return setSessionCookie(response, {
      userId: user.id,
      email: user.email,
      name: user.name,
      image: user.image,
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Внутренняя ошибка сервера" }, { status: 500 });
  }
}
