import { useState } from "react";
import { APP_NETWORK } from "@meridian/shared";
import { useWalletStore } from "../store/wallet";
import { getSelectedWalletId, wallet } from "../lib/wallet";
import { api } from "../lib/api";
import { WALLET_DISCONNECTED_ERROR } from "../lib/errorMapper";

export function useSignAndSubmit() {
  const { revalidate, disconnect } = useWalletStore();
  const [awaitingMobileWallet, setAwaitingMobileWallet] = useState(false);
  // The passphrase is a build-time invariant, not user state. Sourcing it from
  // APP_NETWORK avoids the stale-persisted-network bug (#851) where the store
  // could hold "testnet" on a mainnet build and cause xBull to sign against
  // the wrong network hash.
  const passphrase = APP_NETWORK.passphrase;

  async function signAndSubmit(xdr: string) {
    await revalidate();
    if (!useWalletStore.getState().connected) {
      // Throw a stable, locale-independent code instead of the translated
      // `walletConnect.walletDisconnected` string so mapError() can detect the
      // disconnect in every locale.
      throw new Error(WALLET_DISCONNECTED_ERROR);
    }
    const isMobileWallet =
      (getSelectedWalletId() as string) === "walletconnect";
    if (isMobileWallet) {
      setAwaitingMobileWallet(true);
    }
    let signedXdr: string;
    try {
      signedXdr = await wallet.sign(xdr, passphrase);
    } catch (err) {
      if (err instanceof Error && err.message === "Wallet is not connected") {
        disconnect();
      }
      throw err;
    } finally {
      if (isMobileWallet) {
        setAwaitingMobileWallet(false);
      }
    }
    await api.submitTx({ xdr: signedXdr });
  }

  return { signAndSubmit, passphrase, awaitingMobileWallet };
}
