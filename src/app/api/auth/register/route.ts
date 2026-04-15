import { NextRequest, NextResponse } from "next/server";
import {
  getUserByEmail,
  createUser,
  hashPassword,
} from "@/server/db/database";
import { setSessionCookie } from "@/server/auth/session";

export async function POST(req: NextRequest) {
  try {
    const { name, email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email и пароль обязательны" },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Пароль должен содержать не менее 6 символов" },
        { status: 400 }
      );
    }

    const existing = getUserByEmail(email);
    if (existing) {
      return NextResponse.json(
        { error: "Пользователь с таким email уже существует" },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    const user = createUser({
      email,
      name: name || email.split("@")[0],
      passwordHash,
      provider: "credentials",
    });

    const response = NextResponse.json(
      { success: true, userId: user.id },
      { status: 201 }
    );

    return setSessionCookie(response, {
      userId: user.id,
      email: user.email,
      name: user.name,
    });
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Внутренняя ошибка сервера" }, { status: 500 });
  }
}
