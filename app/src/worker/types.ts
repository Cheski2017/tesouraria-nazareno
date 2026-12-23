import type { Db } from "./db/client";

export type UsuarioSessao = {
  id: string;
  nome: string;
  login: string;
  perfil: "admin" | "tesoureiro" | "consulta";
};

export type Perfil = UsuarioSessao["perfil"];

export type AppEnv = {
  Bindings: Env;
  Variables: {
    db: Db;
    usuario: UsuarioSessao;
  };
};
