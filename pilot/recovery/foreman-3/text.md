A lead hands work to three workers through one daemon. At the start everyone is idle.

1. **Mobile lead starts three tasks through Foreman.** Mobile lead sends Start to Foreman daemon. Foreman daemon is running Three tasks and Mobile lead is Supervising.
2. **Foreman dispatches three independent tasks.** Foreman daemon sends Task to sign-in, camera-roll and push-alerts. All three are running: sign-in has Fix sign-in, camera-roll has Import photos and push-alerts has Send alerts.
3. **One worker gives up while the other two continue.** The worker camera-roll sends Error to Foreman daemon. Now camera-roll has failed with Build broken, and Foreman daemon shows Failure held. Foreman daemon then sends Failure to Mobile lead, whose status becomes Choose next step. The other two workers keep running.
4. **Mobile lead moves the task and Foreman passes it on.** Mobile lead sends Reassign to Foreman daemon. Mobile lead is Supervising again and Foreman daemon shows Task moving. Foreman daemon then sends Take over to push-alerts. The worker push-alerts is running Alerts and photos, and Foreman daemon is running Two tasks.
