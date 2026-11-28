//! Savia — bóvedas de ahorro por negocio y pago protegido (escrow) en Solana.
//!
//! PROTOTIPO SIN AUDITORÍA: usar solo en Devnet, con tokens de prueba.
//!
//! Cuentas:
//!  - `Vault` (PDA ["vault", owner, business_id]): contadores de la bóveda de un negocio.
//!    Sus tokens viven en una cuenta de token PDA ["vault_tokens", vault] con autoridad = vault.
//!  - `Order` (PDA ["order", vault, order_id]): pedido con comprador, vendedor, mint y monto
//!    congelados al financiar. Sus tokens viven en ["order_tokens", order] con autoridad = order.
//!
//! Reglas:
//!  - Solo el dueño deposita, retira (saldo libre) y financia pedidos desde su bóveda.
//!  - Solo el vendedor fijado marca el envío.
//!  - Solo el comprador libera, una única vez y después del envío; el pago va al vendedor fijado.
//!  - El comprador cancela solo antes del envío y los fondos vuelven a la bóveda.
//!  - No existe administrador con acceso a los fondos.

use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

declare_id!("FfBTxM2CKtApKyxTdmtriC8si877wJvGPoMC2KAMoXRt");

pub const VAULT_SEED: &[u8] = b"vault";
pub const VAULT_TOKENS_SEED: &[u8] = b"vault_tokens";
pub const ORDER_SEED: &[u8] = b"order";
pub const ORDER_TOKENS_SEED: &[u8] = b"order_tokens";

#[program]
pub mod savia {
    use super::*;

    /// Crea la bóveda de un negocio para un mint permitido (USDC Devnet o token demo).
    pub fn init_vault(ctx: Context<InitVault>, business_id: [u8; 16]) -> Result<()> {
        let v = &mut ctx.accounts.vault;
        v.owner = ctx.accounts.owner.key();
        v.business_id = business_id;
        v.mint = ctx.accounts.mint.key();
        v.deposited = 0;
        v.withdrawn = 0;
        v.reserved = 0;
        v.spent = 0;
        v.bump = ctx.bumps.vault;
        v.tokens_bump = ctx.bumps.vault_tokens;
        Ok(())
    }

    /// Aporte del dueño: tokens de su cuenta a la bóveda.
    pub fn deposit(ctx: Context<Deposit>, amount: u64) -> Result<()> {
        require!(amount > 0, SaviaError::InvalidAmount);
        let decimals = ctx.accounts.mint.decimals;
        token_interface::transfer_checked(
            CpiContext::new(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.owner_tokens.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.vault_tokens.to_account_info(),
                    authority: ctx.accounts.owner.to_account_info(),
                },
            ),
            amount,
            decimals,
        )?;
        let v = &mut ctx.accounts.vault;
        v.deposited = v.deposited.checked_add(amount).ok_or(SaviaError::Overflow)?;
        emit!(Deposited { vault: v.key(), amount });
        Ok(())
    }

    /// Retiro de saldo libre: lo retenido en pedidos nunca está en la bóveda.
    pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
        require!(amount > 0, SaviaError::InvalidAmount);
        require!(ctx.accounts.vault_tokens.amount >= amount, SaviaError::InsufficientFunds);
        let v = &ctx.accounts.vault;
        let owner = v.owner;
        let business_id = v.business_id;
        let bump = [v.bump];
        let seeds: &[&[u8]] = &[VAULT_SEED, owner.as_ref(), &business_id, &bump];
        token_interface::transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.vault_tokens.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.owner_tokens.to_account_info(),
                    authority: ctx.accounts.vault.to_account_info(),
                },
                &[seeds],
            ),
            amount,
            ctx.accounts.mint.decimals,
        )?;
        let v = &mut ctx.accounts.vault;
        v.withdrawn = v.withdrawn.checked_add(amount).ok_or(SaviaError::Overflow)?;
        emit!(Withdrawn { vault: v.key(), amount });
        Ok(())
    }

    /// Financia un pedido desde la bóveda: comprador, vendedor, mint y monto quedan congelados.
    pub fn fund_order(ctx: Context<FundOrder>, order_id: [u8; 16], amount: u64, seller: Pubkey) -> Result<()> {
        require!(amount > 0, SaviaError::InvalidAmount);
        require!(seller != ctx.accounts.owner.key(), SaviaError::InvalidSeller);
        require!(ctx.accounts.vault_tokens.amount >= amount, SaviaError::InsufficientFunds);
        let v = &ctx.accounts.vault;
        let owner = v.owner;
        let business_id = v.business_id;
        let bump = [v.bump];
        let seeds: &[&[u8]] = &[VAULT_SEED, owner.as_ref(), &business_id, &bump];
        token_interface::transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.vault_tokens.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.order_tokens.to_account_info(),
                    authority: ctx.accounts.vault.to_account_info(),
                },
                &[seeds],
            ),
            amount,
            ctx.accounts.mint.decimals,
        )?;
        let o = &mut ctx.accounts.order;
        o.vault = ctx.accounts.vault.key();
        o.order_id = order_id;
        o.buyer = owner;
        o.seller = seller;
        o.mint = ctx.accounts.mint.key();
        o.amount = amount;
        o.state = OrderState::Funded;
        o.bump = ctx.bumps.order;
        o.tokens_bump = ctx.bumps.order_tokens;
        let v = &mut ctx.accounts.vault;
        v.reserved = v.reserved.checked_add(amount).ok_or(SaviaError::Overflow)?;
        emit!(OrderFunded { order: o.key(), amount, seller });
        Ok(())
    }

    /// El vendedor fijado registra el envío. No libera dinero.
    pub fn mark_shipped(ctx: Context<MarkShipped>) -> Result<()> {
        let o = &mut ctx.accounts.order;
        require!(o.state == OrderState::Funded, SaviaError::InvalidState);
        o.state = OrderState::Shipped;
        emit!(OrderShipped { order: o.key() });
        Ok(())
    }

    /// El comprador confirma la recepción: el pago se libera exactamente una vez al vendedor.
    pub fn release(ctx: Context<Release>) -> Result<()> {
        require!(ctx.accounts.order.state == OrderState::Shipped, SaviaError::InvalidState);
        let o = &ctx.accounts.order;
        let vault_key = o.vault;
        let order_id = o.order_id;
        let amount = o.amount;
        let bump = [o.bump];
        let seeds: &[&[u8]] = &[ORDER_SEED, vault_key.as_ref(), &order_id, &bump];
        token_interface::transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.order_tokens.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.seller_tokens.to_account_info(),
                    authority: ctx.accounts.order.to_account_info(),
                },
                &[seeds],
            ),
            amount,
            ctx.accounts.mint.decimals,
        )?;
        ctx.accounts.order.state = OrderState::Released;
        let v = &mut ctx.accounts.vault;
        v.reserved = v.reserved.checked_sub(amount).ok_or(SaviaError::Overflow)?;
        v.spent = v.spent.checked_add(amount).ok_or(SaviaError::Overflow)?;
        emit!(OrderReleased { order: ctx.accounts.order.key(), amount });
        Ok(())
    }

    /// Cancelación del comprador antes del envío: los fondos vuelven a la bóveda.
    pub fn cancel(ctx: Context<Cancel>) -> Result<()> {
        require!(ctx.accounts.order.state == OrderState::Funded, SaviaError::InvalidState);
        let o = &ctx.accounts.order;
        let vault_key = o.vault;
        let order_id = o.order_id;
        let amount = o.amount;
        let bump = [o.bump];
        let seeds: &[&[u8]] = &[ORDER_SEED, vault_key.as_ref(), &order_id, &bump];
        token_interface::transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.order_tokens.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.vault_tokens.to_account_info(),
                    authority: ctx.accounts.order.to_account_info(),
                },
                &[seeds],
            ),
            amount,
            ctx.accounts.mint.decimals,
        )?;
        ctx.accounts.order.state = OrderState::Cancelled;
        let v = &mut ctx.accounts.vault;
        v.reserved = v.reserved.checked_sub(amount).ok_or(SaviaError::Overflow)?;
        emit!(OrderCancelled { order: ctx.accounts.order.key() });
        Ok(())
    }
}

/* ───────────────────────── cuentas ───────────────────────── */

#[derive(Accounts)]
#[instruction(business_id: [u8; 16])]
pub struct InitVault<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    pub mint: InterfaceAccount<'info, Mint>,
    #[account(init, payer = owner, space = 8 + Vault::INIT_SPACE, seeds = [VAULT_SEED, owner.key().as_ref(), &business_id], bump)]
    pub vault: Account<'info, Vault>,
    #[account(init, payer = owner, seeds = [VAULT_TOKENS_SEED, vault.key().as_ref()], bump, token::mint = mint, token::authority = vault, token::token_program = token_program)]
    pub vault_tokens: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Deposit<'info> {
    pub owner: Signer<'info>,
    #[account(mut, has_one = owner @ SaviaError::Unauthorized, has_one = mint @ SaviaError::WrongMint)]
    pub vault: Account<'info, Vault>,
    #[account(mut, seeds = [VAULT_TOKENS_SEED, vault.key().as_ref()], bump = vault.tokens_bump)]
    pub vault_tokens: InterfaceAccount<'info, TokenAccount>,
    #[account(mut, token::mint = mint, token::authority = owner)]
    pub owner_tokens: InterfaceAccount<'info, TokenAccount>,
    pub mint: InterfaceAccount<'info, Mint>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct Withdraw<'info> {
    pub owner: Signer<'info>,
    #[account(mut, has_one = owner @ SaviaError::Unauthorized, has_one = mint @ SaviaError::WrongMint)]
    pub vault: Account<'info, Vault>,
    #[account(mut, seeds = [VAULT_TOKENS_SEED, vault.key().as_ref()], bump = vault.tokens_bump)]
    pub vault_tokens: InterfaceAccount<'info, TokenAccount>,
    #[account(mut, token::mint = mint, token::authority = owner)]
    pub owner_tokens: InterfaceAccount<'info, TokenAccount>,
    pub mint: InterfaceAccount<'info, Mint>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
#[instruction(order_id: [u8; 16])]
pub struct FundOrder<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut, has_one = owner @ SaviaError::Unauthorized, has_one = mint @ SaviaError::WrongMint)]
    pub vault: Account<'info, Vault>,
    #[account(mut, seeds = [VAULT_TOKENS_SEED, vault.key().as_ref()], bump = vault.tokens_bump)]
    pub vault_tokens: InterfaceAccount<'info, TokenAccount>,
    #[account(init, payer = owner, space = 8 + Order::INIT_SPACE, seeds = [ORDER_SEED, vault.key().as_ref(), &order_id], bump)]
    pub order: Account<'info, Order>,
    #[account(init, payer = owner, seeds = [ORDER_TOKENS_SEED, order.key().as_ref()], bump, token::mint = mint, token::authority = order, token::token_program = token_program)]
    pub order_tokens: InterfaceAccount<'info, TokenAccount>,
    pub mint: InterfaceAccount<'info, Mint>,
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct MarkShipped<'info> {
    pub seller: Signer<'info>,
    #[account(mut, has_one = seller @ SaviaError::Unauthorized)]
    pub order: Account<'info, Order>,
}

#[derive(Accounts)]
pub struct Release<'info> {
    pub buyer: Signer<'info>,
    #[account(mut, address = order.vault @ SaviaError::Unauthorized)]
    pub vault: Account<'info, Vault>,
    #[account(mut, has_one = buyer @ SaviaError::Unauthorized, has_one = mint @ SaviaError::WrongMint)]
    pub order: Account<'info, Order>,
    #[account(mut, seeds = [ORDER_TOKENS_SEED, order.key().as_ref()], bump = order.tokens_bump)]
    pub order_tokens: InterfaceAccount<'info, TokenAccount>,
    /// El pago solo puede ir a una cuenta del vendedor fijado en el pedido.
    #[account(mut, token::mint = mint, token::authority = order.seller)]
    pub seller_tokens: InterfaceAccount<'info, TokenAccount>,
    pub mint: InterfaceAccount<'info, Mint>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct Cancel<'info> {
    pub buyer: Signer<'info>,
    #[account(mut, address = order.vault @ SaviaError::Unauthorized)]
    pub vault: Account<'info, Vault>,
    #[account(mut, seeds = [VAULT_TOKENS_SEED, vault.key().as_ref()], bump = vault.tokens_bump)]
    pub vault_tokens: InterfaceAccount<'info, TokenAccount>,
    #[account(mut, has_one = buyer @ SaviaError::Unauthorized, has_one = mint @ SaviaError::WrongMint)]
    pub order: Account<'info, Order>,
    #[account(mut, seeds = [ORDER_TOKENS_SEED, order.key().as_ref()], bump = order.tokens_bump)]
    pub order_tokens: InterfaceAccount<'info, TokenAccount>,
    pub mint: InterfaceAccount<'info, Mint>,
    pub token_program: Interface<'info, TokenInterface>,
}

/* ───────────────────────── estado ───────────────────────── */

#[account]
#[derive(InitSpace)]
pub struct Vault {
    pub owner: Pubkey,
    pub business_id: [u8; 16],
    pub mint: Pubkey,
    pub deposited: u64,
    pub withdrawn: u64,
    pub reserved: u64,
    pub spent: u64,
    pub bump: u8,
    pub tokens_bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Order {
    pub vault: Pubkey,
    pub order_id: [u8; 16],
    pub buyer: Pubkey,
    pub seller: Pubkey,
    pub mint: Pubkey,
    pub amount: u64,
    pub state: OrderState,
    pub bump: u8,
    pub tokens_bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum OrderState {
    Funded,
    Shipped,
    Released,
    Cancelled,
}

#[event]
pub struct Deposited { pub vault: Pubkey, pub amount: u64 }
#[event]
pub struct Withdrawn { pub vault: Pubkey, pub amount: u64 }
#[event]
pub struct OrderFunded { pub order: Pubkey, pub amount: u64, pub seller: Pubkey }
#[event]
pub struct OrderShipped { pub order: Pubkey }
#[event]
pub struct OrderReleased { pub order: Pubkey, pub amount: u64 }
#[event]
pub struct OrderCancelled { pub order: Pubkey }

#[error_code]
pub enum SaviaError {
    #[msg("Monto inválido")]
    InvalidAmount,
    #[msg("Fondos insuficientes en la bóveda")]
    InsufficientFunds,
    #[msg("No autorizado")]
    Unauthorized,
    #[msg("Mint no permitido para esta bóveda")]
    WrongMint,
    #[msg("Transición de estado inválida")]
    InvalidState,
    #[msg("El vendedor no puede ser el comprador")]
    InvalidSeller,
    #[msg("Desbordamiento aritmético")]
    Overflow,
}
