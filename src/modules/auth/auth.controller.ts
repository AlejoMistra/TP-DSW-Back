import type { Request, Response } from 'express';
import { AuthService } from './auth.service.js';
import type { ActivateAccountInput, LoginInput } from './auth.schemas.js';

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  login = async (req: Request, res: Response) => {
    const { body } = req.validated!;
    const result = await this.authService.login(body as LoginInput);
    res.status(200).json(result);
  };

  me = async (req: Request, res: Response) => {
    const userId = req.user!.userId;
    const user = await this.authService.getCurrentUser(userId);
    res.status(200).json(user);
  }
  
  activateAccount = async (req: Request, res: Response) => {
    const { body } = req.validated!;
    const userId = req.user!.userId;
    const result = await this.authService.activateAccount(
      userId,
      body as ActivateAccountInput,
    );
    res.status(200).json(result);
  };
}
