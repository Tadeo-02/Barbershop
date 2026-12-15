-- CreateTable
CREATE TABLE `categorias` (
    `codCategoria` VARCHAR(36) NOT NULL DEFAULT (uuid()),
    `nombreCategoria` VARCHAR(50) NOT NULL,
    `descCategoria` VARCHAR(250) NOT NULL,
    `descuentoCorte` FLOAT NOT NULL,
    `descuentoProducto` FLOAT NOT NULL,

    PRIMARY KEY (`codCategoria`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `turnos` (
    `codTurno` VARCHAR(36) NOT NULL DEFAULT (uuid()),
    `codCorte` VARCHAR(36) NULL,
    `codCliente` VARCHAR(36) NOT NULL,
    `precioTurno` FLOAT NULL,
    `metodoPago` VARCHAR(20) NULL,
    `fechaCancelacion` DATE NULL,
    `codBarbero` VARCHAR(36) NOT NULL,
    `fechaTurno` DATE NOT NULL,
    `horaDesde` TIME(0) NOT NULL,
    `horaHasta` TIME(0) NOT NULL,
    `estado` VARCHAR(20) NOT NULL,
    `cae` VARCHAR(20) NULL,
    `caeFchVto` VARCHAR(10) NULL,
    `puntoDeVenta` INTEGER NULL,
    `tipoComprobante` INTEGER NULL,
    `voucherNumber` INTEGER NULL,

    INDEX `codBarbero`(`codBarbero`),
    INDEX `codCliente`(`codCliente`),
    INDEX `codCorte`(`codCorte`),
    PRIMARY KEY (`codTurno`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `categoria_vigente` (
    `codCategoriaVigente` VARCHAR(36) NOT NULL DEFAULT (uuid()),
    `codCategoria` VARCHAR(36) NOT NULL,
    `codCliente` VARCHAR(36) NOT NULL,
    `ultimaFechaInicio` DATE NOT NULL,

    INDEX `codCategoria`(`codCategoria`),
    INDEX `codCliente`(`codCliente`),
    PRIMARY KEY (`codCategoriaVigente`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sucursales` (
    `codSucursal` VARCHAR(36) NOT NULL DEFAULT (uuid()),
    `nombre` VARCHAR(30) NOT NULL,
    `calle` VARCHAR(50) NOT NULL,
    `altura` INTEGER NOT NULL,
    `activo` TINYINT NOT NULL DEFAULT 1,

    PRIMARY KEY (`codSucursal`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tipos_corte` (
    `codCorte` VARCHAR(36) NOT NULL DEFAULT (uuid()),
    `nombreCorte` VARCHAR(50) NOT NULL,
    `valorBase` FLOAT NOT NULL,

    PRIMARY KEY (`codCorte`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `usuarios` (
    `codUsuario` VARCHAR(36) NOT NULL DEFAULT (uuid()),
    `dni` VARCHAR(8) NOT NULL,
    `cuil` VARCHAR(13) NULL,
    `codSucursal` VARCHAR(36) NULL,
    `nombre` VARCHAR(50) NOT NULL,
    `apellido` VARCHAR(50) NOT NULL,
    `telefono` VARCHAR(20) NOT NULL,
    `email` VARCHAR(50) NOT NULL,
    `contraseÔö£ÔûÆa` VARCHAR(60) NOT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `emailVerificado` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `email`(`email`),
    INDEX `codSucursal`(`codSucursal`),
    PRIMARY KEY (`codUsuario`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `email_verification_tokens` (
    `id` VARCHAR(36) NOT NULL DEFAULT (uuid()),
    `tokenHash` VARCHAR(64) NOT NULL,
    `expiresAt` DATETIME(0) NOT NULL,
    `consumedAt` DATETIME(0) NULL,
    `createdAt` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `codUsuario` VARCHAR(36) NOT NULL,

    INDEX `idx_email_verification_user`(`codUsuario`),
    INDEX `idx_email_verification_hash`(`tokenHash`),
    INDEX `idx_email_verification_expires`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `password_reset_tokens` (
    `id` VARCHAR(36) NOT NULL DEFAULT (uuid()),
    `tokenHash` VARCHAR(64) NOT NULL,
    `expiresAt` DATETIME(0) NOT NULL,
    `consumedAt` DATETIME(0) NULL,
    `createdAt` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `codUsuario` VARCHAR(36) NOT NULL,

    INDEX `idx_password_reset_user`(`codUsuario`),
    INDEX `idx_password_reset_hash`(`tokenHash`),
    INDEX `idx_password_reset_expires`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `refresh_tokens` (
    `id` VARCHAR(36) NOT NULL DEFAULT (uuid()),
    `codUsuario` VARCHAR(36) NOT NULL,
    `tokenHash` VARCHAR(64) NOT NULL,
    `expiresAt` DATETIME(0) NOT NULL,
    `revokedAt` DATETIME(0) NULL,
    `createdAt` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `idx_refresh_tokens_user`(`codUsuario`),
    INDEX `idx_refresh_tokens_hash`(`tokenHash`),
    INDEX `idx_refresh_tokens_expires`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bloqueos_barbero` (
    `codBloqueo` VARCHAR(36) NOT NULL DEFAULT (uuid()),
    `codBarbero` VARCHAR(36) NOT NULL,
    `fechaHoraDesde` DATETIME(0) NOT NULL,
    `fechaHoraHasta` DATETIME(0) NOT NULL,
    `motivo` VARCHAR(250) NOT NULL,

    INDEX `codBarbero`(`codBarbero`),
    PRIMARY KEY (`codBloqueo`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `productos` (
    `codProducto` VARCHAR(36) NOT NULL DEFAULT (uuid()),
    `nombreProducto` VARCHAR(100) NOT NULL,
    `descProducto` VARCHAR(250) NOT NULL,
    `precioProducto` FLOAT NOT NULL,
    `stockProducto` INTEGER NOT NULL,
    `imagenProducto` VARCHAR(255) NULL,

    PRIMARY KEY (`codProducto`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pedidos` (
    `nroOrden` VARCHAR(36) NOT NULL DEFAULT (uuid()),
    `fechaPedido` DATE NOT NULL,
    `horaPedido` TIME(0) NOT NULL,
    `estadoPedido` VARCHAR(20) NOT NULL,
    `metodoPago` VARCHAR(20) NULL,
    `precioTotalSinDesc` FLOAT NOT NULL,
    `precioTotalConDesc` FLOAT NULL,
    `codCliente` VARCHAR(36) NOT NULL,
    `codSucursal` VARCHAR(36) NULL,
    `nombreEncargado` VARCHAR(50) NULL,
    `apellidoEncargado` VARCHAR(50) NULL,
    `telefonoEncargado` VARCHAR(20) NULL,

    INDEX `codCliente`(`codCliente`),
    INDEX `codSucursal`(`codSucursal`),
    PRIMARY KEY (`nroOrden`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `lineas_pedido` (
    `codLineaPedido` VARCHAR(36) NOT NULL DEFAULT (uuid()),
    `nroOrden` VARCHAR(36) NOT NULL,
    `codProducto` VARCHAR(36) NOT NULL,
    `cantidadProd` INTEGER NOT NULL,
    `precioUnitario` FLOAT NOT NULL,
    `subtotal` FLOAT NOT NULL,

    INDEX `nroOrden`(`nroOrden`),
    INDEX `codProducto`(`codProducto`),
    UNIQUE INDEX `uq_lineas_pedido_nroOrden_codProducto`(`nroOrden`, `codProducto`),
    PRIMARY KEY (`codLineaPedido`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `turnos` ADD CONSTRAINT `fk_turnos_barbero` FOREIGN KEY (`codBarbero`) REFERENCES `usuarios`(`codUsuario`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `turnos` ADD CONSTRAINT `fk_turnos_cliente` FOREIGN KEY (`codCliente`) REFERENCES `usuarios`(`codUsuario`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `turnos` ADD CONSTRAINT `fk_turnos_corte` FOREIGN KEY (`codCorte`) REFERENCES `tipos_corte`(`codCorte`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `categoria_vigente` ADD CONSTRAINT `fk_vigente_categoria` FOREIGN KEY (`codCategoria`) REFERENCES `categorias`(`codCategoria`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `categoria_vigente` ADD CONSTRAINT `fk_vigente_cliente` FOREIGN KEY (`codCliente`) REFERENCES `usuarios`(`codUsuario`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `usuarios` ADD CONSTRAINT `fk_barbero_sucursal` FOREIGN KEY (`codSucursal`) REFERENCES `sucursales`(`codSucursal`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `email_verification_tokens` ADD CONSTRAINT `email_verification_tokens_userId_fkey` FOREIGN KEY (`codUsuario`) REFERENCES `usuarios`(`codUsuario`) ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `password_reset_tokens` ADD CONSTRAINT `password_reset_tokens_userId_fkey` FOREIGN KEY (`codUsuario`) REFERENCES `usuarios`(`codUsuario`) ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `refresh_tokens_userId_fkey` FOREIGN KEY (`codUsuario`) REFERENCES `usuarios`(`codUsuario`) ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `bloqueos_barbero` ADD CONSTRAINT `fk_bloqueos_barbero_usuario` FOREIGN KEY (`codBarbero`) REFERENCES `usuarios`(`codUsuario`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `fk_pedidos_cliente` FOREIGN KEY (`codCliente`) REFERENCES `usuarios`(`codUsuario`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `fk_pedidos_sucursal` FOREIGN KEY (`codSucursal`) REFERENCES `sucursales`(`codSucursal`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `lineas_pedido` ADD CONSTRAINT `fk_lineas_pedido_pedido` FOREIGN KEY (`nroOrden`) REFERENCES `pedidos`(`nroOrden`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `lineas_pedido` ADD CONSTRAINT `fk_lineas_pedido_producto` FOREIGN KEY (`codProducto`) REFERENCES `productos`(`codProducto`) ON DELETE RESTRICT ON UPDATE RESTRICT;

