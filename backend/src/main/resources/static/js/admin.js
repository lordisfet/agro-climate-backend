document.getElementById("createUserBtn").onclick = () => {
    document.getElementById("createUserForm").style.display = "block";
};

document.getElementById("submitUser").onclick = async () => {
    const user = {
        username: document.getElementById("username").value,
        email: document.getElementById("email").value
    };

    const response = await fetch("/api/v1/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(user)
    });

    const result = await response.json();
    console.log("Создан:", result);
};
