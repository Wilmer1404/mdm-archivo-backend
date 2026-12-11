export interface AuthenticatedUserDepartamento {
  id: number;
  sigla: string;
  nombre: string;
  esJefeArea: boolean;
}

export interface AuthenticatedUser {
  id: string;
  dni: string;
  correo: string;
  nombres: string;
  apellidos: string;
  rolCodigo: string;
  permisos: string[];
  departamentos: AuthenticatedUserDepartamento[];
}
