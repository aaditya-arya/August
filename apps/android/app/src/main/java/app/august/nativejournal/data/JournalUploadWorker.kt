package app.august.nativejournal.data

import android.content.Context
import androidx.work.*
import app.august.nativejournal.AugustApplication
import app.august.nativejournal.tasks.TaskRuntime
import kotlinx.coroutines.CancellationException
import java.util.concurrent.TimeUnit

fun scheduleJournalUpload(context: Context, account: String, retryNow: Boolean = false) {
    val request = OneTimeWorkRequestBuilder<JournalUploadWorker>()
        .setInputData(workDataOf("account" to account))
        .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
        .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS).build()
    WorkManager.getInstance(context).enqueueUniqueWork("august-journal-${TaskRuntime.identity(account)}",
        if (retryNow) ExistingWorkPolicy.REPLACE else ExistingWorkPolicy.APPEND_OR_REPLACE, request)
}

class JournalUploadWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val repository = (applicationContext as AugustApplication).repository
        val account = inputData.getString("account") ?: return Result.failure()
        return try {
            repository.initialize()
            if (repository.state.value.accountKey() != account) return Result.success()
            repository.uploadQueued(account)
            Result.success()
        } catch (error: Exception) {
            if (error is CancellationException) throw error
            if (repository.state.value.accountKey() == account) Result.retry() else Result.success()
        }
    }
}
