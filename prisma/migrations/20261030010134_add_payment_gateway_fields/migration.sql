/*
  Warnings:

  - A unique constraint covering the columns `[externalReference]` on the table `payments` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[gatewayOrderId]` on the table `payments` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[gatewayPaymentId]` on the table `payments` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE `payments` ADD COLUMN `externalReference` VARCHAR(191) NULL,
    ADD COLUMN `gatewayOrderId` VARCHAR(191) NULL,
    ADD COLUMN `gatewayPaymentId` VARCHAR(191) NULL,
    ADD COLUMN `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'APPROVED',
    MODIFY `method` ENUM('CREDIT_CARD', 'DEBIT_CARD', 'TRANSFER', 'CASH', 'MERCADO_PAGO', 'OTHER') NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `payments_externalReference_key` ON `payments`(`externalReference`);

-- CreateIndex
CREATE UNIQUE INDEX `payments_gatewayOrderId_key` ON `payments`(`gatewayOrderId`);

-- CreateIndex
CREATE UNIQUE INDEX `payments_gatewayPaymentId_key` ON `payments`(`gatewayPaymentId`);
